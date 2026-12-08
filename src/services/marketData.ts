import { invoke } from "@tauri-apps/api/core";
import { AssetClass, Candle, NewsItem, SentimentData, Timeframe } from "../types/market";

export function isTauriEnv(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

export function detectAssetClass(symbol: string): AssetClass {
  const s = symbol.toUpperCase().trim();
  if (s.endsWith("=X")) return "forex";
  if (s.endsWith("=F")) return "commodities";
  if (
    s.endsWith("USDT") ||
    s.endsWith("BUSD") ||
    s.endsWith("USDC") ||
    s.includes("-USD")
  ) {
    return "crypto";
  }
  return "stocks";
}

function isBinanceSymbol(symbol: string): boolean {
  const s = symbol.toUpperCase().trim();
  return s.endsWith("USDT") || s.endsWith("USDC") || s.endsWith("BUSD");
}

function toBinanceInterval(tf: Timeframe): string {
  const map: Record<Timeframe, string> = {
    "1m": "1m",
    "5m": "5m",
    "15m": "15m",
    "1h": "1h",
    "4h": "4h",
    "1d": "1d",
    "1w": "1w",
  };
  return map[tf];
}

function toYahooParams(tf: Timeframe): { interval: string; range: string } {
  switch (tf) {
    case "1m":
      return { interval: "1m", range: "5d" };
    case "5m":
      return { interval: "5m", range: "1mo" };
    case "15m":
      return { interval: "15m", range: "1mo" };
    case "1h":
      return { interval: "1h", range: "6mo" };
    case "4h":
      // Yahoo has 1h; we aggregate 4x 1h bars cleanly below or fetch 1h
      return { interval: "1h", range: "1y" };
    case "1d":
      return { interval: "1d", range: "2y" };
    case "1w":
      return { interval: "1wk", range: "5y" };
  }
}

function aggregate4hCandles(hourly: Candle[]): Candle[] {
  const buckets = new Map<number, Candle>();
  const fourHours = 4 * 3600;
  for (const c of hourly) {
    const bucketTime = Math.floor(c.time / fourHours) * fourHours;
    const existing = buckets.get(bucketTime);
    if (!existing) {
      buckets.set(bucketTime, { ...c, time: bucketTime });
    } else {
      existing.high = Math.max(existing.high, c.high);
      existing.low = Math.min(existing.low, c.low);
      existing.close = c.close;
      existing.volume += c.volume;
    }
  }
  return Array.from(buckets.values()).sort((a, b) => a.time - b.time);
}

export async function fetchCandles(
  symbol: string,
  timeframe: Timeframe
): Promise<Candle[]> {
  const cleanSymbol = symbol.trim().toUpperCase();

  if (isBinanceSymbol(cleanSymbol)) {
    const interval = toBinanceInterval(timeframe);
    const url = `https://api.binance.com/api/v3/klines?symbol=${encodeURIComponent(
      cleanSymbol
    )}&interval=${interval}&limit=500`;
    const resp = await fetch(url);
    if (!resp.ok) {
      throw new Error(`Binance API fout (${resp.status}) voor ${cleanSymbol}`);
    }
    const raw = (await resp.json()) as Array<
      [number, string, string, string, string, string]
    >;
    return raw.map((k) => ({
      time: Math.floor(k[0] / 1000),
      open: parseFloat(k[1]),
      high: parseFloat(k[2]),
      low: parseFloat(k[3]),
      close: parseFloat(k[4]),
      volume: parseFloat(k[5]),
    }));
  }

  // Stocks, ETFs, Forex, Commodities via Tauri Rust backend (zero CORS issues)
  const { interval, range } = toYahooParams(timeframe);
  if (isTauriEnv()) {
    const candles = await invoke<Candle[]>("fetch_yahoo_candles", {
      symbol: cleanSymbol,
      interval,
      range,
    });
    return timeframe === "4h" ? aggregate4hCandles(candles) : candles;
  }

  // Fallback for standalone browser dev without Tauri
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(
    cleanSymbol
  )}?interval=${interval}&range=${range}`;
  const resp = await fetch(url);
  if (!resp.ok) {
    throw new Error(`Yahoo Finance niet bereikbaar in browser preview (gebruik Tauri app)`);
  }
  const data = await resp.json();
  const res = data?.chart?.result?.[0];
  if (!res?.timestamp) return [];
  const q = res.indicators.quote[0];
  const candles: Candle[] = [];
  for (let i = 0; i < res.timestamp.length; i++) {
    if (
      q.open[i] != null &&
      q.high[i] != null &&
      q.low[i] != null &&
      q.close[i] != null
    ) {
      candles.push({
        time: res.timestamp[i],
        open: q.open[i],
        high: q.high[i],
        low: q.low[i],
        close: q.close[i],
        volume: q.volume?.[i] ?? 0,
      });
    }
  }
  return timeframe === "4h" ? aggregate4hCandles(candles) : candles;
}

export function subscribeBinanceKline(
  symbol: string,
  timeframe: Timeframe,
  onCandle: (candle: Candle) => void
): (() => void) | null {
  if (!isBinanceSymbol(symbol)) return null;
  const wsSymbol = symbol.trim().toLowerCase();
  const interval = toBinanceInterval(timeframe);
  const ws = new WebSocket(
    `wss://stream.binance.com:9443/ws/${wsSymbol}@kline_${interval}`
  );

  ws.onmessage = (event) => {
    try {
      const payload = JSON.parse(event.data);
      const k = payload?.k;
      if (!k) return;
      onCandle({
        time: Math.floor(k.t / 1000),
        open: parseFloat(k.o),
        high: parseFloat(k.h),
        low: parseFloat(k.l),
        close: parseFloat(k.c),
        volume: parseFloat(k.v),
      });
    } catch {
      // ignore malformed ws frame
    }
  };

  return () => {
    if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING) {
      ws.close();
    }
  };
}

export interface TickerQuote {
  symbol: string;
  price: number;
  changePercent: number;
  currency?: string;
  sparkline?: number[];
}

export async function fetchWatchlistQuotes(
  symbols: string[]
): Promise<TickerQuote[]> {
  const cryptoSyms = symbols.filter(isBinanceSymbol);
  const yahooSyms = symbols.filter((s) => !isBinanceSymbol(s));
  const results: TickerQuote[] = [];

  if (cryptoSyms.length > 0) {
    try {
      const resp = await fetch(
        `https://api.binance.com/api/v3/ticker/24hr?symbols=${encodeURIComponent(
          JSON.stringify(cryptoSyms.map((s) => s.toUpperCase()))
        )}`
      );
      if (resp.ok) {
        const data = (await resp.json()) as Array<{
          symbol: string;
          lastPrice: string;
          priceChangePercent: string;
        }>;
        for (const item of data) {
          results.push({
            symbol: item.symbol,
            price: parseFloat(item.lastPrice),
            changePercent: parseFloat(item.priceChangePercent),
            currency: "USD",
          });
        }
      }
    } catch {
      // ignore transient error
    }
  }

  if (yahooSyms.length > 0 && isTauriEnv()) {
    try {
      const quotes = await invoke<
        Array<{
          symbol: string;
          price: number;
          change_percent: number;
          currency?: string | null;
          sparkline?: number[] | null;
        }>
      >("fetch_yahoo_quotes", { symbols: yahooSyms });
      for (const q of quotes) {
        results.push({
          symbol: q.symbol,
          price: q.price,
          changePercent: q.change_percent,
          currency: q.currency ?? undefined,
          sparkline: q.sparkline ?? undefined,
        });
      }
    } catch {
      // ignore transient error
    }
  }

  return results;
}

export async function fetchNews(query?: string): Promise<NewsItem[]> {
  if (isTauriEnv()) {
    return invoke<NewsItem[]>("fetch_market_news", {
      query: query ?? null,
    });
  }
  return [];
}

export async function fetchSentiment(): Promise<SentimentData> {
  if (isTauriEnv()) {
    return invoke<SentimentData>("fetch_fear_greed");
  }
  const resp = await fetch("https://api.alternative.me/fng/?limit=1");
  const json = await resp.json();
  const d = json?.data?.[0];
  return {
    value: parseInt(d?.value ?? "50", 10),
    classification: d?.value_classification ?? "Neutral",
    timestamp: d?.timestamp ?? "",
  };
}

export interface CompanyOverview {
  symbol: string;
  name: string;
  exchange: string;
  currency: string;
  sector: string;
  industry: string;
  logo_url: string;
  website: string;
  description: string;
  ceo?: string;
  hq_location?: string;
  price: number;
  previous_close: number;
  change_percent: number;
  day_high: number | null;
  day_low: number | null;
  week52_high: number | null;
  week52_low: number | null;
  volume: number | null;
}

export async function fetchCompanyOverview(
  symbol: string
): Promise<CompanyOverview | null> {
  if (isTauriEnv()) {
    try {
      return await invoke<CompanyOverview>("fetch_company_overview", {
        symbol,
      });
    } catch {
      return null;
    }
  }
  return null;
}

export async function openExternalUrl(url: string): Promise<void> {
  if (!url) return;
  if (isTauriEnv()) {
    await invoke("open_external_url", { url });
  } else {
    window.open(url, "_blank", "noopener,noreferrer");
  }
}

export interface SymbolSearchResult {
  symbol: string;
  name: string;
  exchange: string;
  quote_type: string;
}

export async function searchSymbols(
  query: string
): Promise<SymbolSearchResult[]> {
  const q = query.trim();
  if (!q) return [];
  if (isTauriEnv()) {
    try {
      return await invoke<SymbolSearchResult[]>("search_symbols", { query: q });
    } catch {
      return [];
    }
  }
  return [];
}

export async function fetchSymbolSectors(
  symbols: string[]
): Promise<Record<string, string>> {
  if (symbols.length === 0) return {};
  if (isTauriEnv()) {
    try {
      return await invoke<Record<string, string>>("fetch_symbol_sectors", {
        symbols,
      });
    } catch {
      return {};
    }
  }
  const fallback: Record<string, string> = {};
  for (const s of symbols) {
    const u = s.toUpperCase();
    if (u.endsWith("USDT") || u.endsWith("USDC") || u.includes("-USD")) {
      fallback[u] = "Crypto";
    } else if (u.endsWith("=X")) {
      fallback[u] = "Forex";
    } else if (u.endsWith("=F")) {
      fallback[u] = "Commodities";
    } else {
      fallback[u] = "Stocks";
    }
  }
  return fallback;
}

export interface EpsQuarterPoint {
  label: string;
  actual: number | null;
  estimate: number | null;
  difference: number | null;
  surprise_pct: number | null;
  next_date: string | null;
}

export interface FinancialPeriodPoint {
  label: string;
  revenue: number;
  earnings: number | null;
  profit_margin: number | null;
}

export interface CompanyFinancials {
  symbol: string;
  currency: string;
  eps_quarterly: EpsQuarterPoint[];
  financials_quarterly: FinancialPeriodPoint[];
  financials_yearly: FinancialPeriodPoint[];
}

export async function fetchCompanyFinancials(
  symbol: string
): Promise<CompanyFinancials | null> {
  if (!isTauriEnv()) return null;
  try {
    return await invoke<CompanyFinancials>("fetch_company_financials", {
      symbol,
    });
  } catch {
    return null;
  }
}

export interface CountryCompanyItem {
  symbol: string;
  name: string;
  price: number;
  change_percent: number;
  market_cap: number | null;
  currency: string;
  sector: string;
}

export interface CountryDashboardData {
  iso_numeric: string;
  alpha2: string;
  name: string;
  flag_url: string;
  capital: string;
  region: string;
  population: number;
  currency_code: string;
  currency_name: string;
  top_companies: CountryCompanyItem[];
}

export async function fetchCountryDashboard(
  isoNumeric: string
): Promise<CountryDashboardData | null> {
  if (!isTauriEnv()) return null;
  try {
    return await invoke<CountryDashboardData>("fetch_country_dashboard", {
      isoNumeric,
    });
  } catch {
    return null;
  }
}

export interface InstitutionalHolder {
  organization: string;
  pct_held: number;
  value: number | null;
  pct_change: number | null;
}

export interface InsiderTransaction {
  name: string;
  relation: string;
  date: string;
  text: string;
  shares: number | null;
  value: number | null;
  is_buy: boolean;
}

export interface CompanyInsights {
  symbol: string;
  currency: string;
  market_cap: number | null;
  trailing_pe: number | null;
  forward_pe: number | null;
  dividend_yield: number | null;
  target_low: number | null;
  target_mean: number | null;
  target_high: number | null;
  analyst_count: number | null;
  recommendation_key: string;
  strong_buy: number;
  buy: number;
  hold: number;
  sell: number;
  strong_sell: number;
  institutions: InstitutionalHolder[];
  insiders: InsiderTransaction[];
  next_earnings_date: string | null;
  ex_dividend_date: string | null;
}

export async function fetchCompanyInsights(
  symbol: string
): Promise<CompanyInsights | null> {
  if (!isTauriEnv()) return null;
  try {
    return await invoke<CompanyInsights>("fetch_company_insights", {
      symbol,
    });
  } catch {
    return null;
  }
}

export interface ArticleContent {
  url: string;
  domain: string;
  title: string;
  site_name: string;
  description: string;
  image_url: string;
  paragraphs: string[];
}

export async function fetchArticleContent(
  url: string
): Promise<ArticleContent | null> {
  if (!isTauriEnv()) return null;
  try {
    return await invoke<ArticleContent>("fetch_article_content", { url });
  } catch {
    return null;
  }
}

export interface ScreenerItem {
  symbol: string;
  name: string;
  price: number;
  change_percent: number;
  volume: number;
  market_cap: number | null;
  trailing_pe: number | null;
  dividend_yield: number | null;
  sector: string;
  currency: string;
}

export interface MarketMoversResponse {
  region: string;
  gainers: ScreenerItem[];
  losers: ScreenerItem[];
  most_active: ScreenerItem[];
}

export interface ScreenerFilter {
  region: "ALL" | "US" | "EU";
  sector: string;
  min_market_cap: number | null;
  max_pe: number | null;
  min_dividend: number | null;
  sort_by: string;
  sort_dir: "DESC" | "ASC";
}

export interface HeatmapTile {
  symbol: string;
  name: string;
  sector: string;
  price: number;
  change_percent: number;
  market_cap: number;
  currency: string;
}

export async function fetchMarketMovers(
  region: "US" | "EU" | "CRYPTO"
): Promise<MarketMoversResponse | null> {
  if (!isTauriEnv()) return null;
  try {
    return await invoke<MarketMoversResponse>("fetch_market_movers", {
      region,
    });
  } catch {
    return null;
  }
}

export async function runYahooScreener(
  filter: ScreenerFilter
): Promise<ScreenerItem[]> {
  if (!isTauriEnv()) return [];
  try {
    return await invoke<ScreenerItem[]>("run_yahoo_screener", { filter });
  } catch {
    return [];
  }
}

export async function fetchSectorHeatmap(
  region: "US" | "EU"
): Promise<HeatmapTile[]> {
  if (!isTauriEnv()) return [];
  try {
    return await invoke<HeatmapTile[]>("fetch_sector_heatmap", { region });
  } catch {
    return [];
  }
}

export interface CeoInfo {
  url: string;
  origin: string;
}

export async function fetchCeoInfo(name: string): Promise<CeoInfo> {
  const clean = name.trim();
  if (!clean) return { url: "", origin: "" };
  if (!isTauriEnv()) {
    return {
      url: `https://en.wikipedia.org/wiki/${encodeURIComponent(clean.replace(/\s+/g, "_"))}`,
      origin: "",
    };
  }
  try {
    return await invoke<CeoInfo>("fetch_ceo_info", { name: clean });
  } catch {
    return {
      url: `https://en.wikipedia.org/wiki/${encodeURIComponent(clean.replace(/\s+/g, "_"))}`,
      origin: "",
    };
  }
}

export interface PersonalCalendarEvent {
  symbol: string;
  name: string;
  kind: "earnings" | "dividend";
  dateStr: string;
  shortDate: string;
  daysAway: number;
}

const insightsCalendarCache = new Map<string, { ts: number; data: CompanyInsights | null }>();

export async function fetchPersonalCalendarEvents(
  items: Array<{ symbol: string; name?: string }>,
  lang: string
): Promise<PersonalCalendarEvent[]> {
  const seen = new Set<string>();
  const uniqueEquities: Array<{ symbol: string; name: string }> = [];
  for (const it of items) {
    const u = it.symbol.trim().toUpperCase();
    if (
      !u ||
      seen.has(u) ||
      u.endsWith("USDT") ||
      u.endsWith("USDC") ||
      u.endsWith("BUSD") ||
      u.includes("=X") ||
      u.includes("=F") ||
      u.startsWith("^")
    ) {
      continue;
    }
    seen.add(u);
    uniqueEquities.push({ symbol: u, name: it.name || u });
  }

  if (uniqueEquities.length === 0) return [];

  const nowMs = Date.now();
  const insightsList = await Promise.all(
    uniqueEquities.slice(0, 20).map(async (eq) => {
      const cached = insightsCalendarCache.get(eq.symbol);
      if (cached && nowMs - cached.ts < 600_000) {
        return { ...eq, insights: cached.data };
      }
      const ins = await fetchCompanyInsights(eq.symbol).catch(() => null);
      insightsCalendarCache.set(eq.symbol, { ts: nowMs, data: ins });
      return { ...eq, insights: ins };
    })
  );

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const events: PersonalCalendarEvent[] = [];

  const parseDate = (raw?: string | null) => {
    if (!raw) return null;
    const d = new Date(raw);
    if (isNaN(d.getTime())) return null;
    d.setHours(0, 0, 0, 0);
    const daysAway = Math.round((d.getTime() - today.getTime()) / 86_400_000);
    if (daysAway < 0 || daysAway > 180) return null;
    const shortDate = d.toLocaleDateString(lang === "nl" ? "nl-NL" : "en-US", {
      day: "numeric",
      month: "short",
    });
    return { daysAway, shortDate };
  };

  for (const row of insightsList) {
    const earn = parseDate(row.insights?.next_earnings_date);
    if (earn) {
      events.push({
        symbol: row.symbol,
        name: row.name,
        kind: "earnings",
        dateStr: row.insights!.next_earnings_date!,
        shortDate: earn.shortDate,
        daysAway: earn.daysAway,
      });
    }
    const div = parseDate(row.insights?.ex_dividend_date);
    if (div) {
      events.push({
        symbol: row.symbol,
        name: row.name,
        kind: "dividend",
        dateStr: row.insights!.ex_dividend_date!,
        shortDate: div.shortDate,
        daysAway: div.daysAway,
      });
    }
  }

  return events.sort((a, b) => a.daysAway - b.daysAway);
}
