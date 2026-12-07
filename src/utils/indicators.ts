import { Candle } from "../types/market";

export interface LinePoint {
  time: number;
  value: number;
}

export interface BollingerResult {
  upper: LinePoint[];
  middle: LinePoint[];
  lower: LinePoint[];
}

export interface MACDResult {
  macd: LinePoint[];
  signal: LinePoint[];
  histogram: Array<{ time: number; value: number; color: string }>;
}

export function calculateSMA(candles: Candle[], period: number): LinePoint[] {
  if (period <= 0 || candles.length < period) return [];
  const res: LinePoint[] = [];
  let sum = 0;
  for (let i = 0; i < candles.length; i++) {
    sum += candles[i].close;
    if (i >= period) {
      sum -= candles[i - period].close;
    }
    if (i >= period - 1) {
      res.push({ time: candles[i].time, value: sum / period });
    }
  }
  return res;
}

export function calculateEMA(candles: Candle[], period: number): LinePoint[] {
  if (period <= 0 || candles.length < period) return [];
  const k = 2 / (period + 1);
  const res: LinePoint[] = [];

  let sum = 0;
  for (let i = 0; i < period; i++) {
    sum += candles[i].close;
  }
  let ema = sum / period;
  res.push({ time: candles[period - 1].time, value: ema });

  for (let i = period; i < candles.length; i++) {
    ema = candles[i].close * k + ema * (1 - k);
    res.push({ time: candles[i].time, value: ema });
  }
  return res;
}

export function calculateBollingerBands(
  candles: Candle[],
  period = 20,
  mult = 2
): BollingerResult {
  const upper: LinePoint[] = [];
  const middle: LinePoint[] = [];
  const lower: LinePoint[] = [];

  if (candles.length < period) return { upper, middle, lower };

  for (let i = period - 1; i < candles.length; i++) {
    const slice = candles.slice(i - period + 1, i + 1);
    const mean = slice.reduce((acc, c) => acc + c.close, 0) / period;
    const variance =
      slice.reduce((acc, c) => acc + Math.pow(c.close - mean, 2), 0) / period;
    const std = Math.sqrt(variance);
    const time = candles[i].time;

    middle.push({ time, value: mean });
    upper.push({ time, value: mean + mult * std });
    lower.push({ time, value: mean - mult * std });
  }

  return { upper, middle, lower };
}

export function calculateVWAP(candles: Candle[]): LinePoint[] {
  if (candles.length === 0) return [];
  const res: LinePoint[] = [];
  let cumPV = 0;
  let cumVol = 0;
  let currentDay = "";

  for (const c of candles) {
    const day = new Date(c.time * 1000).toISOString().slice(0, 10);
    if (day !== currentDay) {
      currentDay = day;
      cumPV = 0;
      cumVol = 0;
    }
    const typicalPrice = (c.high + c.low + c.close) / 3;
    const vol = c.volume > 0 ? c.volume : 1;
    cumPV += typicalPrice * vol;
    cumVol += vol;
    res.push({ time: c.time, value: cumPV / cumVol });
  }
  return res;
}

export function calculateRSI(candles: Candle[], period = 14): LinePoint[] {
  if (candles.length <= period) return [];
  const res: LinePoint[] = [];
  let gains = 0;
  let losses = 0;

  for (let i = 1; i <= period; i++) {
    const diff = candles[i].close - candles[i - 1].close;
    if (diff >= 0) gains += diff;
    else losses -= diff;
  }

  let avgGain = gains / period;
  let avgLoss = losses / period;

  const firstRS = avgLoss === 0 ? 100 : avgGain / avgLoss;
  res.push({
    time: candles[period].time,
    value: avgLoss === 0 ? 100 : 100 - 100 / (1 + firstRS),
  });

  for (let i = period + 1; i < candles.length; i++) {
    const diff = candles[i].close - candles[i - 1].close;
    const gain = diff > 0 ? diff : 0;
    const loss = diff < 0 ? -diff : 0;

    avgGain = (avgGain * (period - 1) + gain) / period;
    avgLoss = (avgLoss * (period - 1) + loss) / period;

    const rsi =
      avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);
    res.push({ time: candles[i].time, value: rsi });
  }

  return res;
}

function emaFromValues(
  points: LinePoint[],
  period: number
): LinePoint[] {
  if (points.length < period) return [];
  const k = 2 / (period + 1);
  const res: LinePoint[] = [];
  let sum = 0;
  for (let i = 0; i < period; i++) sum += points[i].value;
  let ema = sum / period;
  res.push({ time: points[period - 1].time, value: ema });

  for (let i = period; i < points.length; i++) {
    ema = points[i].value * k + ema * (1 - k);
    res.push({ time: points[i].time, value: ema });
  }
  return res;
}

export function calculateMACD(
  candles: Candle[],
  fast = 12,
  slow = 26,
  signalPeriod = 9
): MACDResult {
  const emaFast = calculateEMA(candles, fast);
  const emaSlow = calculateEMA(candles, slow);
  const fastMap = new Map(emaFast.map((p) => [p.time, p.value]));

  const macdLine: LinePoint[] = [];
  for (const s of emaSlow) {
    const f = fastMap.get(s.time);
    if (f !== undefined) {
      macdLine.push({ time: s.time, value: f - s.value });
    }
  }

  const signalLine = emaFromValues(macdLine, signalPeriod);
  const signalMap = new Map(signalLine.map((p) => [p.time, p.value]));

  const histogram: Array<{ time: number; value: number; color: string }> = [];
  for (const m of macdLine) {
    const sig = signalMap.get(m.time);
    if (sig !== undefined) {
      const val = m.value - sig;
      histogram.push({
        time: m.time,
        value: val,
        color: val >= 0 ? "rgba(8, 153, 129, 0.7)" : "rgba(242, 54, 69, 0.7)",
      });
    }
  }

  return { macd: macdLine, signal: signalLine, histogram };
}
