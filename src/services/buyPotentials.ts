import {
  fetchCandles,
  fetchCompanyInsights,
  fetchCompanyOverview,
} from "./marketData";
import { computeOmniScore, getBenchmarkForSymbol } from "../utils/omniScore";

export interface BuyPotentialItem {
  symbol: string;
  name: string;
  price: number;
  changePercent: number;
  currency: string;
  score: number;
  rawScore: number;
  ratingLabel: string;
  techScore: number;
  fundScore: number;
  sentScore: number;
  winRatePct: number | null;
  topSignal: string;
}

const SCAN_POOL = [
  "NVDA", "AAPL", "MSFT", "AMZN", "GOOGL", "META", "AVGO", "LLY",
  "JPM", "V", "COST", "PLTR", "AMD", "LMT", "RTX", "RHM.DE",
  "ASML.AS", "AD.AS", "BESI.AS", "SAP.DE", "MC.PA", "TTE.PA",
  "NOVO-B.CO", "ABI.BR", "UCB.BR", "KBC.BR", "BA.L", "HO.PA",
];

const CACHE_KEY = "omnichart_buy_potentials_v1";
const CACHE_TTL_MS = 15 * 60 * 1000;

export function loadCachedBuyPotentials(): BuyPotentialItem[] | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as {
      ts: number;
      lang: string;
      items: BuyPotentialItem[];
    };
    if (Date.now() - parsed.ts < CACHE_TTL_MS && Array.isArray(parsed.items)) {
      return parsed.items;
    }
  } catch {
    // ignore
  }
  return null;
}

export async function fetchBuyPotentials(
  extraSymbols: string[] = [],
  language: "nl" | "en" = "nl",
  forceRefresh = false
): Promise<BuyPotentialItem[]> {
  if (!forceRefresh) {
    const cached = loadCachedBuyPotentials();
    if (cached && cached.length > 0) return cached;
  }

  const [sp500, stoxx] = await Promise.all([
    fetchCandles("^GSPC", "1d").catch(() => []),
    fetchCandles("^STOXX", "1d").catch(() => []),
  ]);
  const benchMap: Record<string, typeof sp500> = {
    "^GSPC": sp500,
    "^STOXX": stoxx,
  };

  const pool = Array.from(
    new Set([
      ...extraSymbols
        .map((s) => s.trim().toUpperCase())
        .filter((s) => s && !s.endsWith("USDT") && !s.includes("=X") && !s.startsWith("^")),
      ...SCAN_POOL,
    ])
  ).slice(0, 28);

  const results = await Promise.all(
    pool.map(async (sym) => {
      const [ov, candles, ins] = await Promise.all([
        fetchCompanyOverview(sym).catch(() => null),
        fetchCandles(sym, "1d").catch(() => []),
        fetchCompanyInsights(sym).catch(() => null),
      ]);
      const price = ov?.price || candles[candles.length - 1]?.close || 0;
      if (price <= 0 || candles.length < 25) return null;

      const benchSym = getBenchmarkForSymbol(sym).symbol;
      const omni = computeOmniScore({
        symbol: sym,
        candles,
        benchmarkCandles: benchMap[benchSym] ?? [],
        insights: ins,
        overview: ov,
        language,
      });

      const posSig = omni.signals.find((s) => s.type === "positive");
      const topSignal = omni.historicalWinRate
        ? `Win ${omni.historicalWinRate.winRatePct}% (${omni.historicalWinRate.wins}/${omni.historicalWinRate.samples})`
        : posSig
        ? `${posSig.label}`
        : `T:${omni.subScores.technical} F:${omni.subScores.fundamental}`;

      return {
        symbol: sym,
        name: ov?.name || sym,
        price,
        changePercent: ov?.change_percent ?? 0,
        currency: ov?.currency || "USD",
        score: omni.score,
        rawScore: omni.rawScore,
        ratingLabel: omni.ratingLabel,
        techScore: omni.subScores.technical,
        fundScore: omni.subScores.fundamental,
        sentScore: omni.subScores.sentiment,
        winRatePct: omni.historicalWinRate?.winRatePct ?? null,
        topSignal,
      } as BuyPotentialItem;
    })
  );

  const ranked = results
    .filter((r): r is BuyPotentialItem => r !== null)
    .sort((a, b) => b.rawScore - a.rawScore);

  // Prefer >= 7 (Buy / Strong Buy), fallback to top 6 highest overall
  const strong = ranked.filter((r) => r.score >= 7);
  const finalTop = (strong.length >= 3 ? strong : ranked).slice(0, 6);

  try {
    localStorage.setItem(
      CACHE_KEY,
      JSON.stringify({ ts: Date.now(), lang: language, items: finalTop })
    );
  } catch {
    // ignore
  }

  return finalTop;
}
