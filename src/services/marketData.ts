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
        Array<{ symbol: string; price: number; change_percent: number }>
      >("fetch_yahoo_quotes", { symbols: yahooSyms });
      for (const q of quotes) {
        results.push({
          symbol: q.symbol,
          price: q.price,
          changePercent: q.change_percent,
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
