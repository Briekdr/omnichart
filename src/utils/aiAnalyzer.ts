import {
  AIAnalysisResult,
  AISettings,
  Candle,
  PatternDetection,
  Timeframe,
} from "../types/market";
import {
  calculateBollingerBands,
  calculateEMA,
  calculateMACD,
  calculateRSI,
} from "./indicators";

function detectCandlestickPatterns(candles: Candle[]): PatternDetection[] {
  if (candles.length < 5) return [];
  const patterns: PatternDetection[] = [];
  const c1 = candles[candles.length - 1];
  const c2 = candles[candles.length - 2];
  const c3 = candles[candles.length - 3];

  const body1 = Math.abs(c1.close - c1.open);
  const range1 = Math.max(c1.high - c1.low, 1e-9);
  const upperWick1 = c1.high - Math.max(c1.open, c1.close);
  const lowerWick1 = Math.min(c1.open, c1.close) - c1.low;

  const body2 = Math.abs(c2.close - c2.open);

  // Doji
  if (body1 / range1 < 0.1) {
    patterns.push({
      name: "Doji",
      signal: "neutral",
      description: "Besluiteloosheid in de markt; mogelijke trendomslag.",
    });
  }

  // Hammer
  if (lowerWick1 > body1 * 2 && upperWick1 < body1 * 0.6 && c1.close >= c1.open) {
    patterns.push({
      name: "Hammer",
      signal: "bullish",
      description: "Sterke koopdruk vanaf de bodem van de candle.",
    });
  }

  // Shooting Star
  if (upperWick1 > body1 * 2 && lowerWick1 < body1 * 0.6 && c1.close <= c1.open) {
    patterns.push({
      name: "Shooting Star",
      signal: "bearish",
      description: "Afwijzing op hogere niveaus; waarschuwing voor correctie.",
    });
  }

  // Bullish Engulfing
  if (
    c2.close < c2.open &&
    c1.close > c1.open &&
    c1.open <= c2.close &&
    c1.close >= c2.open &&
    body1 > body2
  ) {
    patterns.push({
      name: "Bullish Engulfing",
      signal: "bullish",
      description: "Kopers nemen krachtig de controle over na een rode candle.",
    });
  }

  // Bearish Engulfing
  if (
    c2.close > c2.open &&
    c1.close < c1.open &&
    c1.open >= c2.close &&
    c1.close <= c2.open &&
    body1 > body2
  ) {
    patterns.push({
      name: "Bearish Engulfing",
      signal: "bearish",
      description: "Verkopers duwen de koers volledig onder de vorige groene candle.",
    });
  }

  // Morning Star
  if (
    c3.close < c3.open &&
    body2 < Math.abs(c3.close - c3.open) * 0.4 &&
    c1.close > c1.open &&
    c1.close > (c3.open + c3.close) / 2
  ) {
    patterns.push({
      name: "Morning Star",
      signal: "bullish",
      description: "Klassiek 3-candle omkeerpatroon omhoog.",
    });
  }

  // Evening Star
  if (
    c3.close > c3.open &&
    body2 < Math.abs(c3.close - c3.open) * 0.4 &&
    c1.close < c1.open &&
    c1.close < (c3.open + c3.close) / 2
  ) {
    patterns.push({
      name: "Evening Star",
      signal: "bearish",
      description: "Klassiek 3-candle omkeerpatroon omlaag.",
    });
  }

  return patterns;
}

function findSupportResistance(candles: Candle[]): {
  supports: number[];
  resistances: number[];
} {
  if (candles.length < 20) return { supports: [], resistances: [] };
  const recent = candles.slice(-120);
  const lastPrice = recent[recent.length - 1].close;
  const swingHighs: number[] = [];
  const swingLows: number[] = [];

  for (let i = 3; i < recent.length - 3; i++) {
    const h = recent[i].high;
    const l = recent[i].low;
    if (
      h > recent[i - 1].high &&
      h > recent[i - 2].high &&
      h > recent[i + 1].high &&
      h > recent[i + 2].high
    ) {
      swingHighs.push(h);
    }
    if (
      l < recent[i - 1].low &&
      l < recent[i - 2].low &&
      l < recent[i + 1].low &&
      l < recent[i + 2].low
    ) {
      swingLows.push(l);
    }
  }

  const dedupe = (levels: number[]) => {
    const sorted = [...levels].sort((a, b) => a - b);
    const out: number[] = [];
    for (const lvl of sorted) {
      if (out.length === 0 || Math.abs(lvl - out[out.length - 1]) / lvl > 0.008) {
        out.push(lvl);
      }
    }
    return out;
  };

  const supports = dedupe(swingLows.filter((l) => l < lastPrice))
    .slice(-3)
    .reverse();
  const resistances = dedupe(swingHighs.filter((h) => h > lastPrice)).slice(0, 3);

  return { supports, resistances };
}

export function analyzeChartLocally(
  symbol: string,
  timeframe: Timeframe,
  candles: Candle[]
): AIAnalysisResult {
  if (candles.length < 30) {
    return {
      symbol,
      timeframe,
      score: 0,
      bias: "Neutral",
      summary: "Onvoldoende historische candles voor een betrouwbare analyse.",
      patterns: [],
      supportLevels: [],
      resistanceLevels: [],
      metrics: {
        rsi14: null,
        ema20: null,
        ema50: null,
        macdHist: null,
        bbPosition: "N.v.t.",
      },
      generatedAt: Date.now(),
    };
  }

  const lastClose = candles[candles.length - 1].close;
  const rsiSeries = calculateRSI(candles, 14);
  const ema20Series = calculateEMA(candles, 20);
  const ema50Series = calculateEMA(candles, 50);
  const macdRes = calculateMACD(candles);
  const bb = calculateBollingerBands(candles, 20, 2);

  const rsi14 = rsiSeries.length ? rsiSeries[rsiSeries.length - 1].value : null;
  const ema20 = ema20Series.length ? ema20Series[ema20Series.length - 1].value : null;
  const ema50 = ema50Series.length ? ema50Series[ema50Series.length - 1].value : null;
  const macdHist = macdRes.histogram.length
    ? macdRes.histogram[macdRes.histogram.length - 1].value
    : null;

  let score = 0;

  if (ema20 !== null) {
    score += lastClose > ema20 ? 18 : -18;
  }
  if (ema20 !== null && ema50 !== null) {
    score += ema20 > ema50 ? 22 : -22;
  }
  if (rsi14 !== null) {
    if (rsi14 < 30) score += 20; // oversold bounce potential
    else if (rsi14 > 70) score -= 20; // overbought risk
    else if (rsi14 > 55) score += 10;
    else if (rsi14 < 45) score -= 10;
  }
  if (macdHist !== null) {
    score += macdHist > 0 ? 18 : -18;
  }

  let bbPosition = "Midden in band";
  if (bb.upper.length && bb.lower.length) {
    const up = bb.upper[bb.upper.length - 1].value;
    const low = bb.lower[bb.lower.length - 1].value;
    if (lastClose >= up) {
      bbPosition = "Boven Upper Band (Breakout / Overbought)";
      score += 5;
    } else if (lastClose <= low) {
      bbPosition = "Onder Lower Band (Oversold / Reversal zone)";
      score -= 5;
    }
  }

  const patterns = detectCandlestickPatterns(candles);
  for (const p of patterns) {
    if (p.signal === "bullish") score += 12;
    if (p.signal === "bearish") score -= 12;
  }

  score = Math.max(-100, Math.min(100, Math.round(score)));
  const bias: AIAnalysisResult["bias"] =
    score >= 20 ? "Bullish" : score <= -20 ? "Bearish" : "Neutral";

  const { supports, resistances } = findSupportResistance(candles);

  const trendText =
    ema20 && ema50
      ? ema20 > ema50
        ? "opwaartse structuur (EMA20 > EMA50)"
        : "neerwaartse structuur (EMA20 < EMA50)"
      : "gemengde trend";

  const rsiText =
    rsi14 !== null
      ? `RSI(14) staat op ${rsi14.toFixed(1)} (${
          rsi14 > 70 ? "Overbought" : rsi14 < 30 ? "Oversold" : "Neutraal"
        })`
      : "";

  const patternText =
    patterns.length > 0
      ? `Gedetecteerd patroon: ${patterns.map((p) => p.name).join(", ")}.`
      : "Geen opvallende candlestick-patronen op de laatste bars.";

  const summary = `${symbol} (${timeframe}) toont een ${bias.toLowerCase()} beeld met een ${trendText}. ${rsiText}. ${patternText}`;

  return {
    symbol,
    timeframe,
    score,
    bias,
    summary,
    patterns,
    supportLevels: supports,
    resistanceLevels: resistances,
    metrics: {
      rsi14,
      ema20,
      ema50,
      macdHist,
      bbPosition,
    },
    generatedAt: Date.now(),
  };
}

export async function askExternalAI(
  settings: AISettings,
  prompt: string,
  symbol: string,
  timeframe: Timeframe,
  candles: Candle[]
): Promise<string> {
  const analysis = analyzeChartLocally(symbol, timeframe, candles);
  const last = candles[candles.length - 1];
  const systemContext = `Je bent OmniChart AI, een professionele kwantitatieve & technische marktanalist. Antwoord ALTIJD in exact dezelfde taal waarin de gebruiker zijn vraag stelt, tenzij de gebruiker expliciet om een andere taal vraagt. Gebruik NOOIT emoji's. Antwoord beknopt en feitelijk.
Actieve grafiek: ${symbol} (${timeframe})
Huidige koers: ${last?.close ?? "onbekend"}
Lokale indicatoren: RSI14=${analysis.metrics.rsi14?.toFixed(2) ?? "n/a"}, EMA20=${analysis.metrics.ema20?.toFixed(2) ?? "n/a"}, EMA50=${analysis.metrics.ema50?.toFixed(2) ?? "n/a"}, MACD_Hist=${analysis.metrics.macdHist?.toFixed(4) ?? "n/a"}
Steunniveaus: ${analysis.supportLevels.map((n) => n.toFixed(2)).join(", ") || "geen"}
Weerstandsniveaus: ${analysis.resistanceLevels.map((n) => n.toFixed(2)).join(", ") || "geen"}
Patronen: ${analysis.patterns.map((p) => p.name).join(", ") || "geen"}`;

  const endpoint = settings.apiUrl.replace(/\/$/, "");
  const url = endpoint.endsWith("/chat/completions")
    ? endpoint
    : `${endpoint}/chat/completions`;

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (settings.apiKey.trim()) {
    headers["Authorization"] = `Bearer ${settings.apiKey.trim()}`;
  }

  const resp = await fetch(url, {
    method: "POST",
    headers,
    body: JSON.stringify({
      model: settings.model || "gpt-4o-mini",
      messages: [
        { role: "system", content: systemContext },
        { role: "user", content: prompt },
      ],
      temperature: 0.3,
    }),
  });

  if (!resp.ok) {
    const errText = await resp.text();
    throw new Error(`AI API fout (${resp.status}): ${errText.slice(0, 200)}`);
  }

  const data = await resp.json();
  return (
    data?.choices?.[0]?.message?.content ??
    "Geen antwoord ontvangen van het AI-model."
  );
}
