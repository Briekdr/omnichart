import { useTerminalStore } from "../store/useTerminalStore";
import {
  fetchCandles,
  fetchCompanyInsights,
  fetchNews,
  fetchWatchlistQuotes,
} from "./marketData";
import { calculateEMA, calculateMACD, calculateRSI } from "../utils/indicators";
import { Candle } from "../types/market";
import {
  appendEquitySnapshot,
  convertToEur,
  fetchLiveFxRates,
  inferAssetCurrency,
} from "../utils/fx";

const CRYPTO_24_7 = [
  "BTCUSDT",
  "ETHUSDT",
  "SOLUSDT",
  "XRPUSDT",
  "BNBUSDT",
  "AVAXUSDT",
  "LINKUSDT",
  "DOGEUSDT",
  "ADAUSDT",
  "SUIUSDT",
];

const EU_INTRADAY = ["ASML.AS", "BESI.AS", "RHM.DE"];
const US_INTRADAY = [
  "NVDA",
  "AAPL",
  "MSFT",
  "AMZN",
  "META",
  "AMD",
  "PLTR",
  "AVGO",
  "LMT",
  "RKLB",
];

function getActiveDaytradePool(): string[] {
  const now = new Date();
  const day = now.getUTCDay(); // 0=Sun, 6=Sat
  if (day === 0 || day === 6) {
    return CRYPTO_24_7;
  }
  // Rough UTC market windows: EU ~08:00-16:40 UTC, US ~13:30-21:10 UTC
  const utcMins = now.getUTCHours() * 60 + now.getUTCMinutes();
  const euOpen = utcMins >= 8 * 60 && utcMins <= 16 * 60 + 40;
  const usOpen = utcMins >= 13 * 60 + 30 && utcMins <= 21 * 60 + 10;

  return [
    ...CRYPTO_24_7,
    ...(euOpen ? EU_INTRADAY : []),
    ...(usOpen ? US_INTRADAY : []),
  ];
}

function computeVwap(candles: Candle[]): number | null {
  const slice = candles.slice(-30);
  if (slice.length === 0) return null;
  let pvSum = 0;
  let vSum = 0;
  for (const c of slice) {
    const typical = (c.high + c.low + c.close) / 3;
    const vol = c.volume > 0 ? c.volume : 1;
    pvSum += typical * vol;
    vSum += vol;
  }
  return vSum > 0 ? pvSum / vSum : null;
}

function computeAtrPct(candles: Candle[], period = 14): number {
  if (candles.length < period + 1) return 0.65;
  const slice = candles.slice(-period);
  let sumPct = 0;
  for (const c of slice) {
    if (c.close > 0) {
      sumPct += ((c.high - c.low) / c.close) * 100;
    }
  }
  return sumPct / slice.length;
}

export function evaluateIntraday5m(candles: Candle[]): {
  score: number;
  ema9: number | null;
  ema21: number | null;
  rsi: number | null;
  aboveVwap: boolean;
  macdBull: boolean;
  volBoost: boolean;
  isChoppy: boolean;
  wickRejected: boolean;
  nearResistance: boolean;
  atrPct: number;
  reason: string;
} {
  if (candles.length < 25) {
    return {
      score: 5,
      ema9: null,
      ema21: null,
      rsi: null,
      aboveVwap: false,
      macdBull: false,
      volBoost: false,
      isChoppy: false,
      wickRejected: false,
      nearResistance: false,
      atrPct: 0.65,
      reason: "Onvoldoende 5m candles",
    };
  }
  const lastCandle = candles[candles.length - 1];
  const lastClose = lastCandle.close;
  const ema9Arr = calculateEMA(candles, 9);
  const ema21Arr = calculateEMA(candles, 21);
  const rsiArr = calculateRSI(candles, 14);
  const macdRes = calculateMACD(candles);
  const vwap = computeVwap(candles);
  const atrPct = computeAtrPct(candles, 14);

  const ema9 = ema9Arr[ema9Arr.length - 1]?.value ?? null;
  const ema21 = ema21Arr[ema21Arr.length - 1]?.value ?? null;
  const rsi = rsiArr[rsiArr.length - 1]?.value ?? null;
  const hist = macdRes.histogram[macdRes.histogram.length - 1]?.value ?? 0;

  // Chop detector: EMA9/EMA21 crossovers >= 3 in last 16 bars OR low directional efficiency
  let emaCrossovers = 0;
  const n9 = ema9Arr.length;
  const n21 = ema21Arr.length;
  const checkLen = Math.min(16, n9, n21);
  for (let i = 1; i < checkLen; i++) {
    const prevDiff = ema9Arr[n9 - i - 1].value - ema21Arr[n21 - i - 1].value;
    const curDiff = ema9Arr[n9 - i].value - ema21Arr[n21 - i].value;
    if ((prevDiff <= 0 && curDiff > 0) || (prevDiff >= 0 && curDiff < 0)) {
      emaCrossovers++;
    }
  }
  const dirSlice = candles.slice(-16);
  let pathSum = 0;
  for (let i = 1; i < dirSlice.length; i++) {
    pathSum += Math.abs(dirSlice[i].close - dirSlice[i - 1].close);
  }
  const netMove = Math.abs(
    dirSlice[dirSlice.length - 1].close - dirSlice[0].close
  );
  const efficiency = pathSum > 0 ? netMove / pathSum : 1;
  const isChoppy = emaCrossovers >= 3 || efficiency < 0.2;

  // Upper-wick rejection (fake breakout guard) on latest bar
  const body = Math.abs(lastCandle.close - lastCandle.open);
  const range = Math.max(1e-9, lastCandle.high - lastCandle.low);
  const upperWick = lastCandle.high - Math.max(lastCandle.open, lastCandle.close);
  const wickRejected = upperWick > body * 1.8 && upperWick / range > 0.45;

  // Nearby overhead resistance (30-bar swing high within +0.4%)
  const priorSlice = candles.slice(-32, -2);
  let swingHigh = 0;
  for (const c of priorSlice) {
    if (c.high > swingHigh) swingHigh = c.high;
  }
  const nearResistance =
    swingHigh > lastClose && (swingHigh - lastClose) / lastClose < 0.004;

  const vol3 =
    candles.slice(-3).reduce((s, c) => s + (c.volume || 0), 0) / 3;
  const vol20 =
    candles.slice(-20).reduce((s, c) => s + (c.volume || 0), 0) / 20;

  const aboveVwap = vwap !== null && lastClose > vwap;
  const macdBull = hist > 0;
  const volBoost = vol20 > 0 && vol3 >= vol20 * 1.05;

  let score = 4.5;
  const tags: string[] = [];

  if (ema9 && ema21) {
    if (lastClose > ema9 && ema9 > ema21) {
      score += 2.0;
      tags.push("EMA9>21");
    } else if (lastClose < ema9 && ema9 < ema21) {
      score -= 1.8;
    }
  }
  if (aboveVwap) {
    score += 1.2;
    tags.push(">VWAP");
  } else {
    score -= 0.7;
  }
  if (rsi !== null) {
    if (rsi >= 46 && rsi <= 69) {
      score += 1.1;
      tags.push(`RSI ${rsi.toFixed(0)}`);
    } else if (rsi > 76) {
      score -= 1.2;
    } else if (rsi < 40) {
      score -= 0.8;
    }
  }
  if (macdBull) {
    score += 0.8;
    tags.push("MACD+");
  } else {
    score -= 0.5;
  }
  if (volBoost) {
    score += 0.6;
    tags.push("Vol+");
  }

  return {
    score: Math.max(1, Math.min(10, Math.round(score))),
    ema9,
    ema21,
    rsi,
    aboveVwap,
    macdBull,
    volBoost,
    isChoppy,
    wickRejected,
    nearResistance,
    atrPct,
    reason: tags.join(" • ") || "5m setup",
  };
}

let dayCycleCount = 0;

export async function runDaytradeBotCycle(forceScan = false): Promise<void> {
  const store = useTerminalStore.getState();
  if (store.dayBotScanning) return;

  const isNl = store.language === "nl";
  store.setDayBotScanning(true);
  dayCycleCount++;

  try {
    const fxRates = await fetchLiveFxRates();

    // 1. Manage existing Daytrade positions in parallel
    // (Dynamic ATR SL/TP, Break-Even Protect, Trailing Stop, Momentum Reversal, 6h Time-Stop)
    const openPositions = [...useTerminalStore.getState().dayBotHoldings];
    let totalHoldingsEur = 0;

    if (openPositions.length > 0) {
      const [quotes, posCandlesList] = await Promise.all([
        fetchWatchlistQuotes(openPositions.map((p) => p.symbol)).catch(() => []),
        Promise.all(
          openPositions.map((p) =>
            fetchCandles(p.symbol.toUpperCase(), "5m")
              .then((c) => ({ sym: p.symbol.toUpperCase(), c }))
              .catch(() => ({ sym: p.symbol.toUpperCase(), c: [] as Candle[] }))
          )
        ),
      ]);
      const qMap = new Map(quotes.map((q) => [q.symbol.toUpperCase(), q.price]));
      const cMap = new Map(posCandlesList.map((x) => [x.sym, x.c]));

      for (const pos of openPositions) {
        const sym = pos.symbol.toUpperCase();
        const candles = cMap.get(sym) ?? [];
        const curPrice =
          qMap.get(sym) ||
          candles[candles.length - 1]?.close ||
          pos.avgPrice;
        const eval5m = evaluateIntraday5m(candles);

        useTerminalStore.getState().updateDayBotHighWater(sym, curPrice);
        const effectiveHigh = Math.max(pos.highWaterPrice, curPrice);
        const pnlPct = ((curPrice - pos.avgPrice) / pos.avgPrice) * 100;
        const drawdownFromHigh =
          effectiveHigh > 0
            ? ((curPrice - effectiveHigh) / effectiveHigh) * 100
            : 0;
        const gainAtHigh =
          pos.avgPrice > 0
            ? ((effectiveHigh - pos.avgPrice) / pos.avgPrice) * 100
            : 0;
        const heldHours = (Date.now() - pos.openedAt) / (1000 * 60 * 60);

        const posCur = inferAssetCurrency(sym, pos.currency);
        const curTotalEur = convertToEur(pos.quantity * curPrice, posCur, fxRates);
        const entryTotalEur = convertToEur(
          pos.quantity * pos.avgPrice,
          posCur,
          fxRates
        );
        const realizedPnlEur = curTotalEur - entryTotalEur;

        const beTrigger = Math.max(0.95, pos.stopLossPct * 1.15);
        const trailTrigger = Math.max(1.05, pos.stopLossPct * 1.25);
        const trailDrop = Math.max(0.45, pos.stopLossPct * 0.55);

        let exitReason: string | null = null;
        if (pnlPct <= -pos.stopLossPct) {
          exitReason = `ATR Stop-Loss (${pnlPct.toFixed(2)}%)`;
        } else if (pnlPct >= pos.takeProfitPct) {
          exitReason = `ATR Take-Profit (+${pnlPct.toFixed(2)}%)`;
        } else if (gainAtHigh >= beTrigger && pnlPct <= 0.08) {
          exitReason = isNl
            ? `Break-Even Protect (piek +${gainAtHigh.toFixed(2)}%)`
            : `Break-Even Protect (peak +${gainAtHigh.toFixed(2)}%)`;
        } else if (gainAtHigh >= trailTrigger && drawdownFromHigh <= -trailDrop) {
          exitReason = `Trailing Stop (${pnlPct >= 0 ? "+" : ""}${pnlPct.toFixed(2)}%)`;
        } else if (
          heldHours >= 0.25 &&
          eval5m.ema9 &&
          eval5m.ema21 &&
          eval5m.ema9 < eval5m.ema21 &&
          (eval5m.rsi ?? 50) < 43
        ) {
          exitReason = isNl
            ? `5m Momentum omgeslagen (RSI ${eval5m.rsi?.toFixed(0)})`
            : `5m Momentum reversal (RSI ${eval5m.rsi?.toFixed(0)})`;
        } else if (heldHours >= 6) {
          exitReason = isNl
            ? `6u Time-Stop (${pnlPct >= 0 ? "+" : ""}${pnlPct.toFixed(2)}%)`
            : `6h Time-Stop (${pnlPct >= 0 ? "+" : ""}${pnlPct.toFixed(2)}%)`;
        }

        if (exitReason) {
          const ok = useTerminalStore.getState().executeDayBotSell({
            symbol: sym,
            price: curPrice,
            totalEur: curTotalEur,
            realizedPnlEur,
            realizedPnlPct: pnlPct,
            reason: exitReason,
            score: eval5m.score,
          });
          if (ok) {
            useTerminalStore.getState().appendDayBotLog({
              level: realizedPnlEur >= 0 ? "win" : "loss",
              symbol: sym,
              message: `${isNl ? "VERKOCHT" : "SOLD"} ${pos.quantity}x ${sym} @ ${curPrice.toFixed(curPrice > 10 ? 2 : 4)} (${realizedPnlEur >= 0 ? "+" : ""}€${realizedPnlEur.toFixed(2)} / ${pnlPct >= 0 ? "+" : ""}${pnlPct.toFixed(2)}%) — ${exitReason}`,
            });
          }
        } else {
          totalHoldingsEur += curTotalEur;
        }
      }
    }

    // 2. Scan ALL active open-market tickers in ONE fast parallel wave
    const curState = useTerminalStore.getState();
    const heldSet = new Set(
      curState.dayBotHoldings.map((h) => h.symbol.toUpperCase())
    );
    const totalEquityEur = curState.dayBotCashEur + totalHoldingsEur;
    const minCashBuffer = totalEquityEur * 0.15;

    const shouldScanEntries = forceScan || dayCycleCount % 2 === 1;
    if (!shouldScanEntries || heldSet.size >= 6 || curState.dayBotCashEur <= minCashBuffer + 120) {
      const earliestMs =
        curState.dayBotHistory.length > 0
          ? Math.min(...curState.dayBotHistory.map((t) => t.timestamp))
          : undefined;
      appendEquitySnapshot(
        "omnichart_daybot_equity_curve",
        totalEquityEur,
        earliestMs
      );
      curState.setDayBotLastScanAt(Date.now());
      return;
    }

    // Daily Circuit Breaker: pause new entries after 3 consecutive losses today or -2.5% daily realized loss
    const todayStr = new Date().toDateString();
    const todaySells = curState.dayBotHistory.filter(
      (t) => t.side === "SELL" && new Date(t.timestamp).toDateString() === todayStr
    );
    let consecutiveLosses = 0;
    for (const s of todaySells) {
      if ((s.realizedPnlEur ?? 0) < 0) consecutiveLosses++;
      else break;
    }
    const todayRealizedEur = todaySells.reduce(
      (sum, s) => sum + (s.realizedPnlEur ?? 0),
      0
    );
    if (consecutiveLosses >= 3 || todayRealizedEur <= -(totalEquityEur * 0.025)) {
      curState.appendDayBotLog({
        level: "info",
        message: isNl
          ? `Daglimiet bereikt (${consecutiveLosses} verliezen / €${todayRealizedEur.toFixed(0)} vandaag) — nieuwe aankopen gepauzeerd.`
          : `Daily circuit breaker (${consecutiveLosses} losses / €${todayRealizedEur.toFixed(0)} today) — new entries paused.`,
      });
      curState.setDayBotLastScanAt(Date.now());
      return;
    }

    // Macro-event shield: check if today has live CPI/FOMC/ECB/NFP headlines during key UTC release windows
    let macroShieldActive = false;
    const nowDate = new Date();
    const utcMins = nowDate.getUTCHours() * 60 + nowDate.getUTCMinutes();
    const inMacroWindow =
      (utcMins >= 13 * 60 + 10 && utcMins <= 13 * 60 + 50) ||
      (utcMins >= 18 * 60 + 40 && utcMins <= 19 * 60 + 35);
    if (inMacroWindow) {
      const macroNews = await fetchNews("^GSPC").catch(() => []);
      const todayDay = nowDate.toDateString();
      macroShieldActive = macroNews.slice(0, 8).some((n) => {
        const up = n.title.toUpperCase();
        const isMacroTitle =
          up.includes("CPI") ||
          up.includes("FOMC") ||
          up.includes("ECB") ||
          up.includes("PAYROLLS") ||
          up.includes("FED RATE");
        if (!isMacroTitle) return false;
        if (!n.pub_date) return true;
        const d = new Date(n.pub_date);
        return Number.isNaN(d.getTime()) || d.toDateString() === todayDay;
      });
    }

    // 30-minute cooldown after a losing trade on a ticker
    const nowMs = Date.now();
    const cooldownSet = new Set(
      curState.dayBotHistory
        .filter(
          (t) =>
            t.side === "SELL" &&
            (t.realizedPnlEur ?? 0) < 0 &&
            nowMs - t.timestamp < 30 * 60 * 1000
        )
        .map((t) => t.symbol.toUpperCase())
    );

    const activePool = getActiveDaytradePool().filter(
      (s) => !heldSet.has(s) && !cooldownSet.has(s)
    );
    if (activePool.length === 0) {
      curState.setDayBotLastScanAt(nowMs);
      return;
    }

    // Fetch quotes + 5m candles + BTC regime in parallel
    const [quotes, candleBatches, btc5m] = await Promise.all([
      fetchWatchlistQuotes(activePool).catch(() => []),
      Promise.all(
        activePool.map((sym) =>
          fetchCandles(sym, "5m")
            .then((c) => ({ sym, candles: c }))
            .catch(() => ({ sym, candles: [] as Candle[] }))
        )
      ),
      fetchCandles("BTCUSDT", "5m").catch(() => []),
    ]);

    // BTC regime check: if BTC dropped >= 0.6% in last 15 min, pause altcoin buys
    let btcDumping = false;
    if (btc5m.length >= 4) {
      const bNow = btc5m[btc5m.length - 1].close;
      const bPrev = btc5m[btc5m.length - 4].close;
      if (bPrev > 0 && ((bNow - bPrev) / bPrev) * 100 <= -0.6) {
        btcDumping = true;
      }
    }

    const qMap = new Map(quotes.map((q) => [q.symbol.toUpperCase(), q]));
    const preliminary: Array<{
      sym: string;
      name: string;
      price: number;
      currency: string;
      eval5m: ReturnType<typeof evaluateIntraday5m>;
    }> = [];

    for (const { sym, candles } of candleBatches) {
      if (candles.length < 25) continue;
      const lastCandleTime = candles[candles.length - 1].time * 1000;
      if (nowMs - lastCandleTime > 45 * 60 * 1000) continue;
      if (btcDumping && sym.endsWith("USDT") && sym !== "BTCUSDT") continue;

      const q = qMap.get(sym);
      const price = q?.price || candles[candles.length - 1].close;
      if (price <= 0) continue;

      const eval5m = evaluateIntraday5m(candles);
      if (eval5m.isChoppy || eval5m.wickRejected || eval5m.nearResistance) {
        continue;
      }
      if (!sym.endsWith("USDT") && macroShieldActive) {
        continue;
      }
      if (eval5m.score >= 7 && eval5m.aboveVwap && eval5m.macdBull) {
        const currency = inferAssetCurrency(sym, q?.currency);
        preliminary.push({ sym, name: sym, price, currency, eval5m });
      }
    }

    preliminary.sort((a, b) => b.eval5m.score - a.eval5m.score);

    // Multi-Timeframe Filter (1h EMA20 confirmation) + 24h Earnings Shield on top 5m setups
    const topChecks = await Promise.all(
      preliminary.slice(0, 5).map(async (cand) => {
        const [c1h, ins] = await Promise.all([
          fetchCandles(cand.sym, "1h").catch(() => []),
          cand.sym.endsWith("USDT")
            ? Promise.resolve(null)
            : fetchCompanyInsights(cand.sym).catch(() => null),
        ]);
        if (ins?.next_earnings_date) {
          const eTime = new Date(`${ins.next_earnings_date}T00:00:00`).getTime();
          const diffHours = (eTime - Date.now()) / (1000 * 60 * 60);
          if (diffHours >= -12 && diffHours <= 36) {
            return { cand, mtfOk: false, skipWhy: "Earnings binnen 24u" };
          }
        }
        if (c1h.length >= 20) {
          const ema20_1h = calculateEMA(c1h, 20);
          const lastEma1h = ema20_1h[ema20_1h.length - 1]?.value;
          if (lastEma1h && cand.price < lastEma1h * 0.996) {
            return { cand, mtfOk: false, skipWhy: "1h trend omlaag (MTF filter)" };
          }
        }
        return { cand, mtfOk: true, skipWhy: "" };
      })
    );

    let buys = 0;
    let addedHoldingsEur = 0;
    for (const { cand, mtfOk, skipWhy } of topChecks) {
      if (!mtfOk) {
        useTerminalStore.getState().appendDayBotLog({
          level: "skip",
          symbol: cand.sym,
          message: `${cand.sym} overgeslagen — ${skipWhy}`,
        });
        continue;
      }
      if (buys >= 2) break;
      const st = useTerminalStore.getState();
      if (st.dayBotHoldings.length >= 6) break;
      const avail = st.dayBotCashEur - minCashBuffer;
      const budgetEur = Math.min(totalEquityEur * 0.1, avail);
      if (budgetEur < 100) break;

      const priceEur = convertToEur(cand.price, cand.currency, fxRates);
      if (priceEur <= 0) continue;
      const qty = Number(
        (budgetEur / priceEur).toFixed(cand.price > 50 ? 3 : 2)
      );
      if (qty <= 0) continue;
      const totalEur = Number((qty * priceEur).toFixed(2));
      if (totalEur > st.dayBotCashEur) continue;

      // Dynamic ATR Stop-Loss & Take-Profit (2.1:1 Reward/Risk)
      const dynSl = Number(
        Math.max(0.75, Math.min(2.2, cand.eval5m.atrPct * 2.2)).toFixed(2)
      );
      const dynTp = Number((dynSl * 2.1).toFixed(2));
      const reason = `5m+1h ${cand.eval5m.score}/10 (${cand.eval5m.reason}) • ATR SL -${dynSl}%/TP +${dynTp}%`;

      const ok = st.executeDayBotBuy({
        symbol: cand.sym,
        name: cand.name,
        quantity: qty,
        price: cand.price,
        currency: cand.currency,
        totalEur,
        stopLossPct: dynSl,
        takeProfitPct: dynTp,
        entryScore: cand.eval5m.score,
        entryReason: reason,
      });
      if (ok) {
        buys++;
        addedHoldingsEur += totalEur;
        useTerminalStore.getState().appendDayBotLog({
          level: "buy",
          symbol: cand.sym,
          message: `${isNl ? "GEKOCHT" : "BOUGHT"} ${qty}x ${cand.sym} @ ${cand.price.toFixed(cand.price > 10 ? 2 : 4)} (€${totalEur.toFixed(0)}) — ${reason}`,
        });
      }
    }

    if (buys === 0) {
      useTerminalStore.getState().appendDayBotLog({
        level: "info",
        message: isNl
          ? `5m+1h scan (${activePool.length} open markten${btcDumping ? ", BTC risk-off" : ""}) — geen nieuwe top-setup.`
          : `5m+1h scan (${activePool.length} open markets${btcDumping ? ", BTC risk-off" : ""}) — no new top setup.`,
      });
    }

    const endState = useTerminalStore.getState();
    const earliestMs =
      endState.dayBotHistory.length > 0
        ? Math.min(...endState.dayBotHistory.map((t) => t.timestamp))
        : undefined;
    appendEquitySnapshot(
      "omnichart_daybot_equity_curve",
      endState.dayBotCashEur + totalHoldingsEur + addedHoldingsEur,
      earliestMs
    );
    endState.setDayBotLastScanAt(Date.now());
  } finally {
    useTerminalStore.getState().setDayBotScanning(false);
  }
}
