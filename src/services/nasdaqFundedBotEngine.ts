import { useTerminalStore } from "../store/useTerminalStore";
import { fetchCandles, fetchNews, fetchWatchlistQuotes } from "./marketData";
import { calculateEMA, calculateMACD, calculateRSI } from "../utils/indicators";
import { Candle } from "../types/market";
import {
  appendEquitySnapshot,
  convertToEur,
  fetchLiveFxRates,
  inferAssetCurrency,
} from "../utils/fx";

const NASDAQ_INDEX_TARGETS = ["NQ=F", "QQQ"];
const BREADTH_LEADERS = ["NVDA", "AAPL", "MSFT", "AMZN"];
const NASDAQ_SYMBOLS = [...NASDAQ_INDEX_TARGETS, ...BREADTH_LEADERS];

function computeVwap(candles: Candle[]): number | null {
  const slice = candles.slice(-30);
  if (slice.length === 0) return null;
  let pv = 0;
  let v = 0;
  for (const c of slice) {
    const typ = (c.high + c.low + c.close) / 3;
    const vol = c.volume > 0 ? c.volume : 1;
    pv += typ * vol;
    v += vol;
  }
  return v > 0 ? pv / v : null;
}

function computeAtrPct(candles: Candle[], period = 14): number {
  if (candles.length < period + 1) return 0.18;
  const slice = candles.slice(-period);
  let sum = 0;
  for (const c of slice) {
    if (c.close > 0) sum += ((c.high - c.low) / c.close) * 100;
  }
  return sum / slice.length;
}

function analyzeNasdaqQuant(
  sym: string,
  price: number,
  c1m: Candle[],
  c5m: Candle[],
  c15m: Candle[],
  c1h: Candle[]
) {
  const ema1m9 = calculateEMA(c1m, 9);
  const ema1m21 = calculateEMA(c1m, 21);
  const ema5m9 = calculateEMA(c5m, 9);
  const ema5m21 = calculateEMA(c5m, 21);
  const ema15m20 = calculateEMA(c15m, 20);
  const ema1h20 = c1h.length >= 20 ? calculateEMA(c1h, 20) : [];
  const rsi1mArr = calculateRSI(c1m, 14);
  const macd1m = calculateMACD(c1m);
  const vwap = computeVwap(c1m);
  const atrPct = computeAtrPct(c1m, 14);

  const e1_9 = ema1m9[ema1m9.length - 1]?.value;
  const e1_21 = ema1m21[ema1m21.length - 1]?.value;
  const e5_9 = ema5m9[ema5m9.length - 1]?.value;
  const e5_21 = ema5m21[ema5m21.length - 1]?.value;
  const e15_20 = ema15m20[ema15m20.length - 1]?.value;
  const e1h_20 = ema1h20[ema1h20.length - 1]?.value;
  const rsi1m = rsi1mArr[rsi1mArr.length - 1]?.value ?? 50;

  const hLen = macd1m.histogram.length;
  const histNow = hLen >= 1 ? macd1m.histogram[hLen - 1].value : 0;
  const histPrev = hLen >= 2 ? macd1m.histogram[hLen - 2].value : 0;
  const macdAccelerating = histNow > 0 && histNow >= histPrev;

  const vol3 = c1m.slice(-3).reduce((s, c) => s + (c.volume || 0), 0) / 3;
  const vol20 = c1m.slice(-20).reduce((s, c) => s + (c.volume || 0), 0) / 20;
  const volRatio = vol20 > 0 ? vol3 / vol20 : 1;

  // Efficiency (anti-chop) on 1m
  const dirSlice = c1m.slice(-14);
  let pathSum = 0;
  for (let i = 1; i < dirSlice.length; i++) {
    pathSum += Math.abs(dirSlice[i].close - dirSlice[i - 1].close);
  }
  const netMove =
    dirSlice.length >= 2
      ? Math.abs(dirSlice[dirSlice.length - 1].close - dirSlice[0].close)
      : 0;
  const efficiency = pathSum > 0 ? netMove / pathSum : 0.5;

  // Wick rejection on latest 1m bar
  const lastC = c1m[c1m.length - 1];
  const body = lastC ? Math.abs(lastC.close - lastC.open) : 0;
  const range = lastC ? Math.max(1e-9, lastC.high - lastC.low) : 1;
  const upperWick = lastC
    ? lastC.high - Math.max(lastC.open, lastC.close)
    : 0;
  const wickRejected = upperWick > body * 1.8 && upperWick / range > 0.45;

  // Pullback / anti-chase check: don't enter if stretched > 0.20% above 1m EMA9
  const ema9DistPct = e1_9 && e1_9 > 0 ? ((price - e1_9) / e1_9) * 100 : 0;
  const notOverstretched = ema9DistPct >= -0.04 && ema9DistPct <= 0.20;

  const vwapDistPct = vwap && vwap > 0 ? ((price - vwap) / vwap) * 100 : 0;

  const ema1mBull = Boolean(e1_9 && e1_21 && price > e1_9 && e1_9 > e1_21);
  const ema5mBull = Boolean(e5_9 && e5_21 && price > e5_9 && e5_9 > e5_21);
  const ema15mBull = Boolean(e15_20 && price >= e15_20 * 0.9985);
  const ema1hBull = !e1h_20 || price >= e1h_20 * 0.997;

  let score = 4.0;
  if (ema1mBull) score += 1.5;
  else if (e1_9 && e1_21 && price < e1_9 && e1_9 < e1_21) score -= 1.5;

  if (ema5mBull) score += 1.4;
  else if (e5_9 && e5_21 && price < e5_9 && e5_9 < e5_21) score -= 1.2;

  if (ema15mBull) score += 0.8;
  if (ema1hBull) score += 0.5;
  else score -= 0.9;

  if (vwapDistPct > 0 && vwapDistPct < 0.35) score += 0.9;
  else if (vwapDistPct < 0) score -= 0.7;

  if (rsi1m >= 46 && rsi1m <= 68) score += 0.8;
  else if (rsi1m > 75) score -= 1.2;

  if (macdAccelerating) score += 0.8;
  if (volRatio >= 1.1) score += 0.5;
  if (!notOverstretched) score -= 0.7;
  if (efficiency < 0.22 || wickRejected) score -= 1.2;

  const finalScore = Math.max(1, Math.min(10, Math.round(score)));
  const isBuySetup =
    finalScore >= 7 &&
    ema1mBull &&
    ema5mBull &&
    ema15mBull &&
    ema1hBull &&
    vwapDistPct >= 0 &&
    vwapDistPct <= 0.45 &&
    notOverstretched &&
    !wickRejected &&
    efficiency >= 0.24;

  return {
    symbol: sym,
    price,
    score: finalScore,
    ema1mBull,
    ema5mBull,
    ema15mBull,
    ema1hBull,
    vwapDistPct: Number(vwapDistPct.toFixed(3)),
    rsi1m: Number(rsi1m.toFixed(1)),
    macdAccelerating,
    volRatio: Number(volRatio.toFixed(2)),
    efficiency: Number(efficiency.toFixed(2)),
    atrPct: Number(atrPct.toFixed(3)),
    wickRejected,
    notOverstretched,
    isBuySetup,
    ema1mLabel: ema1mBull ? "BULL" : e1_9 && e1_21 && e1_9 < e1_21 ? "BEAR" : "FLAT",
    ema5mLabel: ema5mBull ? "BULL" : e5_9 && e5_21 && e5_9 < e5_21 ? "BEAR" : "FLAT",
    ema15mLabel: ema15mBull ? "UP" : "DOWN",
    macdSlope: macdAccelerating ? "ACCEL+" : histNow > 0 ? "POS" : "NEG",
  };
}

export async function runNasdaqFundedBotCycle(forceScan = false): Promise<void> {
  const store = useTerminalStore.getState();
  if (store.nqBotScanning || store.nqBotStatus === "breached") return;

  const isNl = store.language === "nl";
  store.setNqBotScanning(true);

  try {
    const fxRates = await fetchLiveFxRates();
    const nowDate = new Date();
    const todayIso = nowDate.toISOString().slice(0, 10);

    // 1. Manage existing Nasdaq open positions
    const openPos = [...useTerminalStore.getState().nqBotHoldings];
    let totalHoldingsEur = 0;

    if (openPos.length > 0) {
      const [quotes, candles1mList] = await Promise.all([
        fetchWatchlistQuotes(openPos.map((p) => p.symbol)).catch(() => []),
        Promise.all(
          openPos.map((p) =>
            fetchCandles(p.symbol.toUpperCase(), "1m")
              .then((c) => ({ sym: p.symbol.toUpperCase(), c }))
              .catch(() => ({ sym: p.symbol.toUpperCase(), c: [] as Candle[] }))
          )
        ),
      ]);
      const qMap = new Map(quotes.map((q) => [q.symbol.toUpperCase(), q.price]));
      const cMap = new Map(candles1mList.map((x) => [x.sym, x.c]));

      for (const pos of openPos) {
        const sym = pos.symbol.toUpperCase();
        const c1m = cMap.get(sym) ?? [];
        const curPrice = qMap.get(sym) || c1m[c1m.length - 1]?.close || pos.avgPrice;

        useTerminalStore.getState().updateNqBotHighWater(sym, curPrice);
        const effHigh = Math.max(pos.highWaterPrice, curPrice);
        const pnlPct = ((curPrice - pos.avgPrice) / pos.avgPrice) * 100;
        const gainAtHigh = ((effHigh - pos.avgPrice) / pos.avgPrice) * 100;
        const ddFromHigh = ((curPrice - effHigh) / effHigh) * 100;
        const heldMins = (Date.now() - pos.openedAt) / (1000 * 60);

        const curEur = convertToEur(pos.quantity * curPrice, pos.currency, fxRates);
        const entryEur = convertToEur(pos.quantity * pos.avgPrice, pos.currency, fxRates);
        const pnlEur = curEur - entryEur;

        let exitReason: string | null = null;
        let exitScore = pos.entryScore;

        if (c1m.length >= 22) {
          const e9 = calculateEMA(c1m, 9);
          const e21 = calculateEMA(c1m, 21);
          const macd = calculateMACD(c1m);
          const last9 = e9[e9.length - 1]?.value;
          const last21 = e21[e21.length - 1]?.value;
          const hLen = macd.histogram.length;
          const hNow = hLen >= 1 ? macd.histogram[hLen - 1].value : 0;

          if (pnlPct <= -pos.stopLossPct) {
            exitReason = `Scalp SL (${pnlPct.toFixed(2)}%)`;
          } else if (pnlPct >= pos.takeProfitPct) {
            exitReason = `Scalp TP (+${pnlPct.toFixed(2)}%)`;
          } else if (gainAtHigh >= 0.25 && pnlPct <= 0.04) {
            exitReason = `Break-Even (+${gainAtHigh.toFixed(2)}% piek)`;
          } else if (gainAtHigh >= 0.35 && ddFromHigh <= -0.18) {
            exitReason = `Trailing Scalp (+${pnlPct.toFixed(2)}%)`;
          } else if (heldMins >= 5 && last9 && last21 && last9 < last21 && hNow < 0) {
            exitReason = `1m Momentum flip (${pnlPct >= 0 ? "+" : ""}${pnlPct.toFixed(2)}%)`;
            exitScore = 4;
          } else if (heldMins >= 90) {
            exitReason = `90m Time-Stop (${pnlPct >= 0 ? "+" : ""}${pnlPct.toFixed(2)}%)`;
          }
        } else if (pnlPct <= -pos.stopLossPct || pnlPct >= pos.takeProfitPct) {
          exitReason = `Target/SL (${pnlPct.toFixed(2)}%)`;
        }

        if (exitReason) {
          const ok = useTerminalStore.getState().executeNqBotSell({
            symbol: sym,
            price: curPrice,
            totalEur: curEur,
            realizedPnlEur: pnlEur,
            realizedPnlPct: pnlPct,
            reason: exitReason,
            score: exitScore,
          });
          if (ok) {
            useTerminalStore.getState().appendNqBotLog({
              level: pnlEur >= 0 ? "win" : "loss",
              symbol: sym,
              message: `${isNl ? "VERKOCHT" : "SOLD"} ${pos.quantity}x ${sym} @ ${curPrice.toFixed(2)} (${pnlEur >= 0 ? "+" : ""}€${pnlEur.toFixed(2)} / ${pnlPct >= 0 ? "+" : ""}${pnlPct.toFixed(2)}%) — ${exitReason}`,
            });
          }
        } else {
          totalHoldingsEur += curEur;
        }
      }
    }

    // 2. Prop-Firm 100K Drawdown & Target Checks
    const st = useTerminalStore.getState();
    const totalEquityEur = st.nqBotCashEur + totalHoldingsEur;

    if (st.nqBotDailyDate !== todayIso) {
      st.setNqBotDailyBaseline(todayIso, totalEquityEur);
    }

    const dailyStart =
      st.nqBotDailyDate === todayIso ? st.nqBotDailyStartEur : totalEquityEur;
    const dailyDdPct = ((totalEquityEur - dailyStart) / dailyStart) * 100;

    if (totalEquityEur <= 92000) {
      st.setNqBotStatus("breached");
      st.setNqBotEnabled(false);
      st.appendNqBotLog({
        level: "loss",
        message: isNl
          ? `CHALLENGE GEFAALD: Max Drawdown -8% (€92.000) bereikt. Bot gestopt.`
          : `CHALLENGE BREACHED: Max Drawdown -8% (€92,000) hit. Bot stopped.`,
      });
      return;
    }

    if (totalEquityEur >= 108000 && st.nqBotStatus !== "funded") {
      st.setNqBotStatus("funded");
      st.appendNqBotLog({
        level: "win",
        message: isNl
          ? `FUNDED TARGET GEHAALD (+8% / €108.000+)! Prop-account geslaagd.`
          : `FUNDED TARGET PASSED (+8% / €108,000+)! Prop challenge passed.`,
      });
    }

    if (dailyDdPct <= -4.0) {
      st.appendNqBotLog({
        level: "info",
        message: isNl
          ? `Dagelijkse Prop-limiet (-4% vandaag) bereikt — nieuwe entries gepauzeerd tot morgen.`
          : `Daily Prop Limit (-4% today) hit — new entries paused until tomorrow.`,
      });
      st.setNqBotLastScanAt(Date.now());
      return;
    }

    // Opening Whipsaw Guard (first 10 min of US Cash open: 14:30-14:40 UTC) & Macro News Shield
    const utcMins = nowDate.getUTCHours() * 60 + nowDate.getUTCMinutes();
    const isOpeningWhipsaw = utcMins >= 14 * 60 + 30 && utcMins <= 14 * 60 + 40;
    let macroShield = false;
    const inMacroWindow =
      (utcMins >= 13 * 60 + 10 && utcMins <= 13 * 60 + 50) ||
      (utcMins >= 18 * 60 + 40 && utcMins <= 19 * 60 + 35);
    if (inMacroWindow) {
      const mNews = await fetchNews("QQQ").catch(() => []);
      const todayDay = nowDate.toDateString();
      macroShield = mNews.slice(0, 6).some((n) => {
        const u = n.title.toUpperCase();
        const hit =
          u.includes("CPI") ||
          u.includes("FOMC") ||
          u.includes("PAYROLLS") ||
          u.includes("FED RATE");
        if (!hit) return false;
        if (!n.pub_date) return true;
        const d = new Date(n.pub_date);
        return Number.isNaN(d.getTime()) || d.toDateString() === todayDay;
      });
    }

    // 3. Multi-Timeframe Quant Analysis on Nasdaq (1m + 5m + 15m + 1h)
    const heldSet = new Set(st.nqBotHoldings.map((h) => h.symbol.toUpperCase()));
    const nowMs = Date.now();
    const cooldownSet = new Set(
      st.nqBotHistory
        .filter(
          (t) =>
            t.side === "SELL" &&
            (t.realizedPnlEur ?? 0) < 0 &&
            nowMs - t.timestamp < 2 * 60 * 1000
        )
        .map((t) => t.symbol.toUpperCase())
    );

    const quotes = await fetchWatchlistQuotes(NASDAQ_SYMBOLS).catch(() => []);
    const qMap = new Map(quotes.map((q) => [q.symbol.toUpperCase(), q]));

    const analyses = await Promise.all(
      NASDAQ_SYMBOLS.map(async (sym) => {
        const [c1m, c5m, c15m, c1h] = await Promise.all([
          fetchCandles(sym, "1m").catch(() => []),
          fetchCandles(sym, "5m").catch(() => []),
          fetchCandles(sym, "15m").catch(() => []),
          fetchCandles(sym, "1h").catch(() => []),
        ]);
        if (c1m.length < 25 || c5m.length < 22 || c15m.length < 20) return null;
        const last1mMs = c1m[c1m.length - 1].time * 1000;
        if (nowMs - last1mMs > 20 * 60 * 1000) return null;

        const q = qMap.get(sym);
        const price = q?.price || c1m[c1m.length - 1].close;
        if (price <= 0) return null;
        return {
          ...analyzeNasdaqQuant(sym, price, c1m, c5m, c15m, c1h),
          currency: inferAssetCurrency(sym, q?.currency),
        };
      })
    );

    const valid = analyses.filter((a): a is NonNullable<typeof a> => a !== null);

    // Nasdaq Breadth confirmation: how many of NVDA/AAPL/MSFT/AMZN are bullish on 1m+5m?
    const leaderSet = valid.filter((v) => BREADTH_LEADERS.includes(v.symbol));
    const bullishLeaders = leaderSet.filter((l) => l.ema1mBull || l.ema5mBull).length;
    const breadthOk = leaderSet.length === 0 || bullishLeaders >= 2;

    if (valid.length > 0) {
      const primary =
        valid.find((v) => v.symbol === "NQ=F") ??
        valid.find((v) => v.symbol === "QQQ") ??
        valid[0];
      useTerminalStore.getState().setNqBotAnalysis({
        symbol: primary.symbol,
        price: primary.price,
        score: primary.score,
        ema1m: primary.ema1mLabel,
        ema5m: primary.ema5mLabel,
        ema15m: primary.ema15mLabel,
        vwapDistPct: primary.vwapDistPct,
        rsi1m: primary.rsi1m,
        macdSlope: primary.macdSlope,
        volRatio: primary.volRatio,
        efficiency: primary.efficiency,
        atrPct: primary.atrPct,
        verdict:
          isOpeningWhipsaw || macroShield
            ? "SHIELD WAIT"
            : primary.isBuySetup && breadthOk
            ? "BUY SETUP"
            : "WAIT / SCAN",
        updatedAt: nowMs,
      });
    } else if (forceScan) {
      useTerminalStore.getState().appendNqBotLog({
        level: "info",
        message: isNl
          ? "Nasdaq-beurs is momenteel gesloten (geen verse 1m candles)."
          : "Nasdaq market is currently closed (no fresh 1m candles).",
      });
    }

    if (isOpeningWhipsaw || macroShield) {
      useTerminalStore.getState().setNqBotLastScanAt(Date.now());
      return;
    }

    // 4. Trade ONLY the Nasdaq-100 index itself (NQ=F primary, QQQ fallback)
    // Individual stocks (NVDA, AAPL, MSFT, AMZN) are used purely as Breadth confirmation!
    const nqValid = valid.find((v) => v.symbol === "NQ=F");
    const qqqValid = valid.find((v) => v.symbol === "QQQ");
    const indexPool = nqValid ? [nqValid] : qqqValid ? [qqqValid] : [];

    const buyCandidates = indexPool
      .filter((v) => {
        if (!v.isBuySetup || heldSet.has(v.symbol) || cooldownSet.has(v.symbol)) {
          return false;
        }
        return breadthOk;
      })
      .sort((a, b) => b.score - a.score);

    let buys = 0;
    let addedEur = 0;
    for (const cand of buyCandidates) {
      if (buys >= 2) break;
      const cur = useTerminalStore.getState();
      if (cur.nqBotHoldings.length >= 3) break;
      const minCash = totalEquityEur * 0.15;
      const avail = cur.nqBotCashEur - minCash;
      const budgetEur = Math.min(totalEquityEur * 0.22, avail);
      if (budgetEur < 1000) break;

      const priceEur = convertToEur(cand.price, cand.currency, fxRates);
      if (priceEur <= 0) continue;
      const qty = Number((budgetEur / priceEur).toFixed(2));
      if (qty <= 0) continue;
      const totalEur = Number((qty * priceEur).toFixed(2));
      if (totalEur > cur.nqBotCashEur) continue;

      const dynSl = Number(Math.max(0.25, Math.min(0.55, cand.atrPct * 2.1)).toFixed(2));
      const dynTp = Number((dynSl * 2.0).toFixed(2));
      const reason = `NQ Quant ${cand.score}/10 (1m:${cand.ema1mLabel} 5m:${cand.ema5mLabel} 15m:${cand.ema15mLabel} • Breadth ${bullishLeaders}/${leaderSet.length || 4} • SL -${dynSl}%/TP +${dynTp}%)`;

      const ok = cur.executeNqBotBuy({
        symbol: cand.symbol,
        name: cand.symbol === "NQ=F" ? "Nasdaq-100 Futures" : cand.symbol,
        quantity: qty,
        price: cand.price,
        currency: cand.currency,
        totalEur,
        stopLossPct: dynSl,
        takeProfitPct: dynTp,
        entryScore: cand.score,
        entryReason: reason,
      });

      if (ok) {
        buys++;
        addedEur += totalEur;
        useTerminalStore.getState().appendNqBotLog({
          level: "buy",
          symbol: cand.symbol,
          message: `${isNl ? "SCALP KOOP" : "SCALP BUY"} ${qty}x ${cand.symbol} @ ${cand.price.toFixed(2)} (€${totalEur.toFixed(0)}) — ${reason}`,
        });
      }
    }

    const endState = useTerminalStore.getState();
    const earliestMs =
      endState.nqBotHistory.length > 0
        ? Math.min(...endState.nqBotHistory.map((t) => t.timestamp))
        : undefined;
    appendEquitySnapshot(
      "omnichart_nqbot_equity_curve",
      endState.nqBotCashEur + totalHoldingsEur + addedEur,
      earliestMs
    );
    endState.setNqBotLastScanAt(Date.now());
  } finally {
    useTerminalStore.getState().setNqBotScanning(false);
  }
}
