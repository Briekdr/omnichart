import { Candle, NewsItem } from "../types/market";
import {
  CompanyFinancials,
  CompanyInsights,
  CompanyOverview,
} from "../services/marketData";
import { calculateEMA, calculateMACD, calculateRSI } from "./indicators";

export type OmniRatingKey = "strong_buy" | "buy" | "hold" | "sell";

export interface OmniSignal {
  id: string;
  type: "positive" | "negative";
  category: "technical" | "fundamental" | "sentiment" | "risk";
  label: string;
  detail: string;
  weight: number;
}

export interface HistoricalWinRate {
  winRatePct: number;
  wins: number;
  samples: number;
  avgReturn3m: number;
}

export interface OmniScoreResult {
  score: number; // 1..10
  rawScore: number; // 1.0..10.0
  rating: OmniRatingKey;
  ratingLabel: string;
  benchmarkSymbol: string;
  benchmarkLabel: string;
  benchmarkAlpha3m: number | null; // % outperformance vs benchmark over ~3M
  dataCoveragePct: number; // 0..100% honest data completeness
  historicalWinRate: HistoricalWinRate | null;
  subScores: {
    technical: number;
    fundamental: number;
    sentiment: number;
    risk: number;
  };
  signals: OmniSignal[];
}

const EU_SUFFIXES = [
  ".AS",
  ".BR",
  ".PA",
  ".DE",
  ".MI",
  ".MC",
  ".SW",
  ".L",
  ".ST",
  ".CO",
  ".OL",
  ".HE",
  ".LS",
  ".VI",
  ".IR",
];

export function getBenchmarkForSymbol(symbol: string): {
  symbol: string;
  label: string;
} {
  const upper = symbol.trim().toUpperCase();
  if (EU_SUFFIXES.some((suf) => upper.endsWith(suf))) {
    return { symbol: "^STOXX", label: "STOXX Europe 600" };
  }
  return { symbol: "^GSPC", label: "S&P 500" };
}

function clampScore(val: number): number {
  return Math.max(1, Math.min(10, Math.round(val)));
}

function clampFloat(val: number): number {
  return Math.max(1, Math.min(10, Number(val.toFixed(1))));
}

function periodReturn(candles: Candle[], lookbackBars: number): number | null {
  if (candles.length < 2) return null;
  const idx = Math.max(0, candles.length - 1 - lookbackBars);
  const start = candles[idx]?.close;
  const end = candles[candles.length - 1]?.close;
  if (!start || !end || start <= 0) return null;
  return ((end - start) / start) * 100;
}

function getSectorPeThresholds(sector?: string): {
  attractive: number;
  fair: number;
  rich: number;
} {
  const s = (sector || "").toLowerCase();
  if (
    s.includes("tech") ||
    s.includes("communication") ||
    s.includes("software")
  ) {
    return { attractive: 24, fair: 36, rich: 55 };
  }
  if (
    s.includes("financial") ||
    s.includes("energy") ||
    s.includes("utilit") ||
    s.includes("real estate") ||
    s.includes("basic material")
  ) {
    return { attractive: 12, fair: 18, rich: 28 };
  }
  if (s.includes("health") || s.includes("consumer") || s.includes("industr")) {
    return { attractive: 18, fair: 28, rich: 44 };
  }
  return { attractive: 16, fair: 25, rich: 42 };
}

function computeHistoricalWinRate(
  candles: Candle[],
  bullishSetup: boolean
): HistoricalWinRate | null {
  if (candles.length < 130) return null;
  const ema20 = calculateEMA(candles, 20);
  const ema50 = calculateEMA(candles, 50);
  const rsiArr = calculateRSI(candles, 14);

  const ema20Map = new Map(ema20.map((p) => [p.time, p.value]));
  const ema50Map = new Map(ema50.map((p) => [p.time, p.value]));
  const rsiMap = new Map(rsiArr.map((p) => [p.time, p.value]));

  let samples = 0;
  let wins = 0;
  let retSum = 0;

  // Step by 10 trading days (~2 weeks) so samples are independent
  for (let i = 55; i < candles.length - 64; i += 10) {
    const c = candles[i];
    const fwd = candles[i + 63];
    const e20 = ema20Map.get(c.time);
    const e50 = ema50Map.get(c.time);
    const r = rsiMap.get(c.time);
    if (!e20 || !e50 || r === undefined || c.close <= 0) continue;

    const matches = bullishSetup
      ? c.close > e20 && e20 > e50 && r >= 45 && r <= 72
      : c.close < e20 && e20 < e50 && r >= 28 && r <= 55;

    if (!matches) continue;
    const fwdRet = ((fwd.close - c.close) / c.close) * 100;
    samples++;
    retSum += fwdRet;
    if (fwdRet > 0) wins++;
  }

  if (samples < 3) return null;
  return {
    winRatePct: Math.round((wins / samples) * 100),
    wins,
    samples,
    avgReturn3m: Number((retSum / samples).toFixed(1)),
  };
}

const POS_NEWS_WORDS = [
  "beat",
  "beats",
  "surge",
  "surges",
  "rally",
  "upgrade",
  "upgraded",
  "growth",
  "record",
  "profit",
  "outperform",
  "bullish",
  "strong",
  "raises",
  "higher",
  "dividend",
  "buyback",
];

const NEG_NEWS_WORDS = [
  "miss",
  "misses",
  "drop",
  "drops",
  "plunge",
  "downgrade",
  "downgraded",
  "loss",
  "cut",
  "cuts",
  "bearish",
  "weak",
  "lawsuit",
  "probe",
  "recall",
  "warning",
  "slump",
  "decline",
];

export function computeOmniScore(params: {
  symbol: string;
  candles: Candle[];
  benchmarkCandles?: Candle[];
  insights?: CompanyInsights | null;
  overview?: CompanyOverview | null;
  financials?: CompanyFinancials | null;
  news?: NewsItem[];
  language?: "nl" | "en";
}): OmniScoreResult {
  const {
    symbol,
    candles,
    benchmarkCandles = [],
    insights,
    overview,
    financials,
    news = [],
    language = "nl",
  } = params;

  const isNl = language === "nl";
  const bench = getBenchmarkForSymbol(symbol);
  const signals: OmniSignal[] = [];

  const lastClose =
    candles.length > 0
      ? candles[candles.length - 1].close
      : overview?.price ?? 0;

  // =========================================================================
  // 1. TECHNICAL SUB-SCORE (1..10) + Risk-Adjusted Momentum & Anti-Top Filter
  // =========================================================================
  const hasTech = candles.length >= 25 && lastClose > 0;
  let techRaw = 5.5;
  let benchmarkAlpha3m: number | null = null;
  let isBullishTrend = true;

  if (hasTech) {
    const ema20 = calculateEMA(candles, 20);
    const ema50 = calculateEMA(candles, 50);
    const ema200 = candles.length >= 200 ? calculateEMA(candles, 200) : [];
    const rsiArr = calculateRSI(candles, 14);
    const macdRes = calculateMACD(candles);

    const lastEma20 = ema20[ema20.length - 1]?.value;
    const lastEma50 = ema50[ema50.length - 1]?.value;
    const lastEma200 = ema200[ema200.length - 1]?.value;
    const lastRsi = rsiArr[rsiArr.length - 1]?.value;
    const lastMacd = macdRes.macd[macdRes.macd.length - 1]?.value;
    const lastMacdSignal = macdRes.signal[macdRes.signal.length - 1]?.value;
    const lastMacdHist = macdRes.histogram[macdRes.histogram.length - 1]?.value;

    // Trend alignment
    if (lastEma20 && lastEma50) {
      if (lastClose > lastEma20 && lastEma20 > lastEma50) {
        techRaw += 1.2;
        isBullishTrend = true;
        signals.push({
          id: "ema_bull",
          type: "positive",
          category: "technical",
          label: isNl ? "Opwaartse EMA-trend" : "Bullish EMA trend",
          detail: isNl
            ? "Koers boven EMA20 & EMA50"
            : "Price above EMA20 & EMA50",
          weight: 1.2,
        });
      } else if (lastClose < lastEma20 && lastEma20 < lastEma50) {
        techRaw -= 1.2;
        isBullishTrend = false;
        signals.push({
          id: "ema_bear",
          type: "negative",
          category: "technical",
          label: isNl ? "Neerwaartse EMA-trend" : "Bearish EMA trend",
          detail: isNl
            ? "Koers onder EMA20 & EMA50"
            : "Price below EMA20 & EMA50",
          weight: 1.2,
        });
      }
    }

    if (lastEma200) {
      if (lastClose > lastEma200) techRaw += 0.7;
      else techRaw -= 0.7;
    }

    // RSI sweet spot + anti-overextension check
    const ret10d = periodReturn(candles, 10) ?? 0;
    if (typeof lastRsi === "number") {
      if (ret10d > 18 && lastRsi > 72) {
        techRaw -= 0.9;
        signals.push({
          id: "overextended_top",
          type: "negative",
          category: "technical",
          label: isNl ? "Sterk opgelopen (korte termijn)" : "Short-term overextended",
          detail: `+${ret10d.toFixed(0)}% in 10d • RSI ${lastRsi.toFixed(0)}`,
          weight: 1.0,
        });
      } else if (lastRsi >= 50 && lastRsi <= 68) {
        techRaw += 0.8;
        signals.push({
          id: "rsi_healthy",
          type: "positive",
          category: "technical",
          label: isNl ? "Gezond momentum" : "Healthy momentum",
          detail: `RSI(14) ${lastRsi.toFixed(0)}`,
          weight: 0.8,
        });
      } else if (lastRsi > 75) {
        techRaw -= 0.7;
        signals.push({
          id: "rsi_overbought",
          type: "negative",
          category: "technical",
          label: isNl ? "Overbought zone" : "Overbought RSI",
          detail: `RSI(14) ${lastRsi.toFixed(0)}`,
          weight: 0.7,
        });
      } else if (lastRsi < 32) {
        techRaw += 0.4;
        signals.push({
          id: "rsi_oversold",
          type: "positive",
          category: "technical",
          label: isNl ? "Oversold herstelkans" : "Oversold bounce setup",
          detail: `RSI(14) ${lastRsi.toFixed(0)}`,
          weight: 0.5,
        });
      } else if (lastRsi < 45) {
        techRaw -= 0.6;
      }
    }

    // MACD histogram
    if (
      typeof lastMacdHist === "number" &&
      typeof lastMacd === "number" &&
      typeof lastMacdSignal === "number"
    ) {
      if (lastMacdHist > 0 && lastMacd > lastMacdSignal) techRaw += 0.6;
      else if (lastMacdHist < 0 && lastMacd < lastMacdSignal) techRaw -= 0.6;
    }

    // 3M return + Benchmark Relative Strength + Risk-Adjusted Momentum
    const ret3m = periodReturn(candles, 63);
    const benchRet3m =
      benchmarkCandles.length >= 20 ? periodReturn(benchmarkCandles, 63) : null;

    if (ret3m !== null && benchRet3m !== null) {
      benchmarkAlpha3m = ret3m - benchRet3m;
      if (benchmarkAlpha3m >= 4) {
        techRaw += 1.3;
        signals.push({
          id: "alpha_pos",
          type: "positive",
          category: "technical",
          label: isNl
            ? `Verslaat ${bench.label}`
            : `Outperforming ${bench.label}`,
          detail: `+${benchmarkAlpha3m.toFixed(1)}% alpha (3M)`,
          weight: 1.4,
        });
      } else if (benchmarkAlpha3m <= -4) {
        techRaw -= 1.3;
        signals.push({
          id: "alpha_neg",
          type: "negative",
          category: "technical",
          label: isNl
            ? `Blijft achter bij ${bench.label}`
            : `Lagging ${bench.label}`,
          detail: `${benchmarkAlpha3m.toFixed(1)}% alpha (3M)`,
          weight: 1.4,
        });
      }
    }

    // Volume confirmation (last 5 vs 20)
    if (candles.length >= 20) {
      const vol5 =
        candles.slice(-5).reduce((s, c) => s + (c.volume || 0), 0) / 5;
      const vol20 =
        candles.slice(-20).reduce((s, c) => s + (c.volume || 0), 0) / 20;
      const ret5 = periodReturn(candles, 5) ?? 0;
      if (vol20 > 0 && vol5 > vol20 * 1.25) {
        if (ret5 > 0) techRaw += 0.5;
        else if (ret5 < 0) techRaw -= 0.5;
      }
    }
  }

  // =========================================================================
  // 2. FUNDAMENTAL SUB-SCORE (1..10) — Sector-Relative + Quarterly Acceleration
  // =========================================================================
  const hasFundInsights = Boolean(
    insights &&
      (insights.trailing_pe !== null ||
        insights.forward_pe !== null ||
        insights.dividend_yield !== null)
  );
  const hasFinancials = Boolean(
    financials &&
      (financials.financials_yearly.length >= 2 ||
        financials.financials_quarterly.length >= 2)
  );
  const hasFund = hasFundInsights || hasFinancials;
  let fundRaw = 5.5;

  const peLimits = getSectorPeThresholds(overview?.sector);

  if (insights) {
    const pe = insights.forward_pe ?? insights.trailing_pe;
    if (pe !== null && pe > 0) {
      if (pe <= peLimits.attractive) {
        fundRaw += 1.3;
        signals.push({
          id: "pe_attractive",
          type: "positive",
          category: "fundamental",
          label: isNl
            ? "Aantrekkelijke sector-waardering"
            : "Attractive sector valuation",
          detail: `P/E ${pe.toFixed(1)}x`,
          weight: 1.1,
        });
      } else if (pe <= peLimits.fair) {
        fundRaw += 0.5;
      } else if (pe > peLimits.rich) {
        fundRaw -= 1.1;
        signals.push({
          id: "pe_expensive",
          type: "negative",
          category: "fundamental",
          label: isNl ? "Hoge waarderingsmultiple" : "Rich valuation multiple",
          detail: `P/E ${pe.toFixed(1)}x`,
          weight: 1.0,
        });
      }
    } else if (insights.trailing_pe !== null && insights.trailing_pe < 0) {
      fundRaw -= 1.2;
      signals.push({
        id: "unprofitable",
        type: "negative",
        category: "fundamental",
        label: isNl ? "Negatieve winst" : "Negative trailing earnings",
        detail: isNl ? "Verlieslatend" : "Unprofitable",
        weight: 1.1,
      });
    }

    if (
      insights.trailing_pe &&
      insights.forward_pe &&
      insights.trailing_pe > 0 &&
      insights.forward_pe > 0 &&
      insights.forward_pe < insights.trailing_pe * 0.88
    ) {
      fundRaw += 0.8;
      signals.push({
        id: "fwd_growth",
        type: "positive",
        category: "fundamental",
        label: isNl ? "Verwachte winstgroei" : "Expected earnings growth",
        detail: `Fwd P/E ${insights.forward_pe.toFixed(1)}x vs ${insights.trailing_pe.toFixed(1)}x`,
        weight: 0.9,
      });
    }

    if (insights.dividend_yield !== null && insights.dividend_yield > 0) {
      if (insights.dividend_yield >= 2.0 && insights.dividend_yield <= 7.5) {
        fundRaw += 0.6;
        signals.push({
          id: "div_solid",
          type: "positive",
          category: "fundamental",
          label: isNl ? "Sterk dividendprofiel" : "Solid dividend yield",
          detail: `${insights.dividend_yield.toFixed(2)}%`,
          weight: 0.7,
        });
      } else {
        fundRaw += 0.3;
      }
    }
  }

  if (financials && financials.financials_yearly.length >= 2) {
    const latest =
      financials.financials_yearly[financials.financials_yearly.length - 1];
    const prev =
      financials.financials_yearly[financials.financials_yearly.length - 2];
    if (latest.revenue && prev.revenue && prev.revenue > 0) {
      const revGrowth = ((latest.revenue - prev.revenue) / prev.revenue) * 100;
      if (revGrowth >= 10) {
        fundRaw += 0.9;
        signals.push({
          id: "rev_growth",
          type: "positive",
          category: "fundamental",
          label: isNl ? "Sterke omzetgroei" : "Strong revenue growth",
          detail: `+${revGrowth.toFixed(1)}% YoY`,
          weight: 1.0,
        });
      } else if (revGrowth < -5) {
        fundRaw -= 0.9;
        signals.push({
          id: "rev_drop",
          type: "negative",
          category: "fundamental",
          label: isNl ? "Dalende omzet" : "Contracting revenue",
          detail: `${revGrowth.toFixed(1)}% YoY`,
          weight: 0.9,
        });
      }
    }
    const margin =
      latest.profit_margin ??
      (latest.revenue > 0 && latest.earnings !== null
        ? (latest.earnings / latest.revenue) * 100
        : null);
    if (margin !== null) {
      if (margin >= 15) fundRaw += 0.7;
      else if (margin < 0) fundRaw -= 0.8;
    }
  }

  // Quarterly revenue acceleration check
  if (financials && financials.financials_quarterly.length >= 3) {
    const q = financials.financials_quarterly;
    const qLast = q[q.length - 1];
    const qPrev = q[q.length - 2];
    const qPrev2 = q[q.length - 3];
    if (qPrev.revenue > 0 && qPrev2.revenue > 0) {
      const g1 = ((qLast.revenue - qPrev.revenue) / qPrev.revenue) * 100;
      const g0 = ((qPrev.revenue - qPrev2.revenue) / qPrev2.revenue) * 100;
      if (g1 > 3 && g1 > g0 + 3) {
        fundRaw += 0.8;
        signals.push({
          id: "qtr_accel",
          type: "positive",
          category: "fundamental",
          label: isNl ? "Versnellende kwartaalomzet" : "Accelerating quarterly sales",
          detail: `+${g1.toFixed(1)}% QoQ`,
          weight: 0.95,
        });
      }
    }
  }

  // =========================================================================
  // 3. SENTIMENT SUB-SCORE (1..10)
  // =========================================================================
  const totalRecs = insights
    ? insights.strong_buy +
      insights.buy +
      insights.hold +
      insights.sell +
      insights.strong_sell
    : 0;
  const hasSent =
    Boolean(insights && (insights.target_mean !== null || totalRecs > 0)) ||
    news.length > 0;
  let sentRaw = 5.5;

  if (insights) {
    if (insights.target_mean && lastClose > 0) {
      const upside = ((insights.target_mean - lastClose) / lastClose) * 100;
      if (upside >= 12) {
        sentRaw += 1.6;
        signals.push({
          id: "target_up",
          type: "positive",
          category: "sentiment",
          label: isNl ? "Hoog analisten-koersdoel" : "Strong analyst upside",
          detail: `+${upside.toFixed(1)}% upside`,
          weight: 1.5,
        });
      } else if (upside >= 4) {
        sentRaw += 0.7;
      } else if (upside <= -8) {
        sentRaw -= 1.4;
        signals.push({
          id: "target_down",
          type: "negative",
          category: "sentiment",
          label: isNl
            ? "Koers boven analistendoel"
            : "Trading above analyst target",
          detail: `${upside.toFixed(1)}%`,
          weight: 1.3,
        });
      }
    }

    if (totalRecs > 0) {
      const bullRatio = (insights.strong_buy + insights.buy) / totalRecs;
      const bearRatio = (insights.sell + insights.strong_sell) / totalRecs;
      if (bullRatio >= 0.65) {
        sentRaw += 1.2;
        signals.push({
          id: "analyst_buy",
          type: "positive",
          category: "sentiment",
          label: isNl ? "Brede Buy-consensus" : "Strong Buy consensus",
          detail: `${Math.round(bullRatio * 100)}% Buy (${totalRecs})`,
          weight: 1.1,
        });
      } else if (bearRatio >= 0.35) {
        sentRaw -= 1.2;
        signals.push({
          id: "analyst_sell",
          type: "negative",
          category: "sentiment",
          label: isNl ? "Voorzichtige analisten" : "Bearish analyst ratings",
          detail: `${Math.round(bearRatio * 100)}% Sell`,
          weight: 1.1,
        });
      }
    }

    if (insights.insiders && insights.insiders.length > 0) {
      let buys = 0;
      let sells = 0;
      for (const ins of insights.insiders.slice(0, 10)) {
        if (ins.is_buy) buys++;
        else sells++;
      }
      if (buys > sells + 1) sentRaw += 0.6;
      else if (sells > buys + 3) sentRaw -= 0.4;
    }
  }

  if (news.length > 0) {
    let newsScore = 0;
    for (const item of news.slice(0, 12)) {
      const t = item.title.toLowerCase();
      if (POS_NEWS_WORDS.some((w) => t.includes(w))) newsScore += 1;
      if (NEG_NEWS_WORDS.some((w) => t.includes(w))) newsScore -= 1;
    }
    if (newsScore >= 3) {
      sentRaw += 0.7;
      signals.push({
        id: "news_pos",
        type: "positive",
        category: "sentiment",
        label: isNl ? "Positief nieuwssentiment" : "Positive news flow",
        detail: `${news.length} ${isNl ? "recente berichten" : "recent headlines"}`,
        weight: 0.7,
      });
    } else if (newsScore <= -3) {
      sentRaw -= 0.7;
      signals.push({
        id: "news_neg",
        type: "negative",
        category: "sentiment",
        label: isNl ? "Negatief nieuwssentiment" : "Negative news flow",
        detail: `${news.length} ${isNl ? "recente berichten" : "recent headlines"}`,
        weight: 0.7,
      });
    }
  }

  // =========================================================================
  // 4. RISK / VOLATILITY + RISK-ADJUSTED MOMENTUM (1..10)
  // =========================================================================
  const hasRisk =
    candles.length >= 25 ||
    Boolean(overview?.week52_high && overview?.week52_low);
  let riskRaw = 6.2;

  if (candles.length >= 25) {
    const slice = candles.slice(-60);
    const rets: number[] = [];
    for (let i = 1; i < slice.length; i++) {
      const prevC = slice[i - 1].close;
      const curC = slice[i].close;
      if (prevC > 0) rets.push((curC - prevC) / prevC);
    }
    if (rets.length > 5) {
      const mean = rets.reduce((a, b) => a + b, 0) / rets.length;
      const variance =
        rets.reduce((a, b) => a + (b - mean) ** 2, 0) / rets.length;
      const annVol = Math.sqrt(variance) * Math.sqrt(252) * 100;

      // Sharpe-like risk-adjusted 3M momentum
      const ret3m = periodReturn(candles, 63);
      if (ret3m !== null && annVol > 5) {
        const riskAdj = ret3m / annVol;
        if (riskAdj >= 0.75) riskRaw += 0.8;
        else if (riskAdj <= -0.5) riskRaw -= 0.8;
      }

      if (annVol <= 22) {
        riskRaw += 1.5;
        signals.push({
          id: "vol_low",
          type: "positive",
          category: "risk",
          label: isNl ? "Lage volatiliteit" : "Low volatility",
          detail: `${annVol.toFixed(0)}% ${isNl ? "geannualiseerd" : "annualized"}`,
          weight: 1.0,
        });
      } else if (annVol >= 45) {
        riskRaw -= 1.8;
        signals.push({
          id: "vol_high",
          type: "negative",
          category: "risk",
          label: isNl ? "Hoge volatiliteit" : "High volatility",
          detail: `${annVol.toFixed(0)}% ${isNl ? "geannualiseerd" : "annualized"}`,
          weight: 1.1,
        });
      } else if (annVol >= 33) {
        riskRaw -= 0.7;
      }
    }
  }

  if (
    overview?.week52_high &&
    overview?.week52_low &&
    lastClose > 0 &&
    overview.week52_high > overview.week52_low
  ) {
    const pos =
      (lastClose - overview.week52_low) /
      (overview.week52_high - overview.week52_low);
    if (pos >= 0.45 && pos <= 0.88) {
      riskRaw += 0.6;
    } else if (pos < 0.2) {
      riskRaw -= 0.8;
      signals.push({
        id: "near_52w_low",
        type: "negative",
        category: "risk",
        label: isNl ? "Dicht bij 52-weeks dieptepunt" : "Near 52-week low",
        detail: `${Math.round(pos * 100)}% ${isNl ? "van 52W-range" : "of 52W range"}`,
        weight: 0.8,
      });
    }
  }

  // =========================================================================
  // 5. LIVE HISTORICAL WIN-RATE MINI-BACKTEST + HONEST DATA COVERAGE
  // =========================================================================
  const historicalWinRate = computeHistoricalWinRate(candles, isBullishTrend);
  let winRateAdj = 0;
  if (historicalWinRate && historicalWinRate.samples >= 5) {
    if (historicalWinRate.winRatePct >= 62) {
      winRateAdj = 0.5;
      signals.push({
        id: "winrate_high",
        type: "positive",
        category: "technical",
        label: isNl
          ? "Sterke historische setup"
          : "High historical win-rate setup",
        detail: `${historicalWinRate.winRatePct}% (${historicalWinRate.wins}/${historicalWinRate.samples})`,
        weight: 1.3,
      });
    } else if (historicalWinRate.winRatePct <= 38) {
      winRateAdj = -0.5;
      signals.push({
        id: "winrate_low",
        type: "negative",
        category: "technical",
        label: isNl
          ? "Zwakke historische setup"
          : "Weak historical win-rate setup",
        detail: `${historicalWinRate.winRatePct}% (${historicalWinRate.wins}/${historicalWinRate.samples})`,
        weight: 1.2,
      });
    }
  }

  const subScores = {
    technical: clampScore(techRaw),
    fundamental: clampScore(fundRaw),
    sentiment: clampScore(sentRaw),
    risk: clampScore(riskRaw),
  };

  // Dynamic weighting over pillars that actually have real data
  const activePillars: Array<{ val: number; w: number }> = [];
  if (hasTech) activePillars.push({ val: subScores.technical, w: 0.32 });
  if (hasFund) activePillars.push({ val: subScores.fundamental, w: 0.28 });
  if (hasSent) activePillars.push({ val: subScores.sentiment, w: 0.22 });
  if (hasRisk) activePillars.push({ val: subScores.risk, w: 0.18 });

  const totalActiveWeight = activePillars.reduce((s, p) => s + p.w, 0);
  const weightedBase =
    totalActiveWeight > 0
      ? activePillars.reduce((s, p) => s + p.val * (p.w / totalActiveWeight), 0)
      : 5.5;

  const rawScore = clampFloat(weightedBase + winRateAdj);
  const score = clampScore(rawScore);

  const coverageParts =
    (hasTech ? 30 : 0) +
    (hasFundInsights ? 20 : 0) +
    (hasFinancials ? 15 : 0) +
    (hasSent ? 20 : 0) +
    (benchmarkCandles.length >= 20 ? 15 : 0);
  const dataCoveragePct = Math.min(100, coverageParts);

  let rating: OmniRatingKey = "hold";
  let ratingLabel = isNl ? "Houden" : "Hold";
  if (score >= 8) {
    rating = "strong_buy";
    ratingLabel = isNl ? "Sterk Koop" : "Strong Buy";
  } else if (score === 7) {
    rating = "buy";
    ratingLabel = isNl ? "Koop" : "Buy";
  } else if (score <= 3) {
    rating = "sell";
    ratingLabel = isNl ? "Verkoop" : "Sell";
  }

  const positives = signals
    .filter((s) => s.type === "positive")
    .sort((a, b) => b.weight - a.weight)
    .slice(0, 3);
  const negatives = signals
    .filter((s) => s.type === "negative")
    .sort((a, b) => b.weight - a.weight)
    .slice(0, 3);

  return {
    score,
    rawScore,
    rating,
    ratingLabel,
    benchmarkSymbol: bench.symbol,
    benchmarkLabel: bench.label,
    benchmarkAlpha3m,
    dataCoveragePct,
    historicalWinRate,
    subScores,
    signals: [...positives, ...negatives],
  };
}

export function getOmniScoreColor(score: number): string {
  if (score >= 7) return "#089981";
  if (score <= 3) return "#f23645";
  return "#f59e0b";
}
