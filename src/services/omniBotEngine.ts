import { useTerminalStore } from "../store/useTerminalStore";
import {
  fetchCandles,
  fetchCompanyFinancials,
  fetchCompanyInsights,
  fetchCompanyOverview,
  fetchNews,
} from "./marketData";
import { computeOmniScore, getBenchmarkForSymbol } from "../utils/omniScore";
import { calculateEMA } from "../utils/indicators";
import {
  appendEquitySnapshot,
  convertToEur,
  fetchLiveFxRates,
  inferAssetCurrency,
} from "../utils/fx";

export type BotRiskMode = "safe" | "balanced" | "aggressive";

export interface BotProfile {
  mode: BotRiskMode;
  minScore: number;
  minTech: number;
  minRisk: number;
  minWinRate: number;
  minAlpha3m: number;
  minCoverage: number;
  maxPositions: number;
  maxPosPct: number;
  cashReservePct: number;
  maxBuysPerCycle: number;
  stopLossPct: number;
  takeProfitPct: number;
  trailingTriggerPct: number;
  trailingDropPct: number;
  exitScoreThreshold: number;
}

export function getBotProfile(mode: BotRiskMode): BotProfile {
  if (mode === "safe") {
    return {
      mode: "safe",
      minScore: 8,
      minTech: 6,
      minRisk: 6,
      minWinRate: 62,
      minAlpha3m: 0,
      minCoverage: 70,
      maxPositions: 5,
      maxPosPct: 0.08,
      cashReservePct: 0.25,
      maxBuysPerCycle: 1,
      stopLossPct: 4.5,
      takeProfitPct: 12,
      trailingTriggerPct: 6,
      trailingDropPct: 3,
      exitScoreThreshold: 5,
    };
  }
  if (mode === "aggressive") {
    return {
      mode: "aggressive",
      minScore: 6,
      minTech: 6,
      minRisk: 3,
      minWinRate: 48,
      minAlpha3m: -6,
      minCoverage: 55,
      maxPositions: 8,
      maxPosPct: 0.18,
      cashReservePct: 0.08,
      maxBuysPerCycle: 3,
      stopLossPct: 9,
      takeProfitPct: 24,
      trailingTriggerPct: 10,
      trailingDropPct: 5.5,
      exitScoreThreshold: 3,
    };
  }
  return {
    mode: "balanced",
    minScore: 7,
    minTech: 6,
    minRisk: 5,
    minWinRate: 55,
    minAlpha3m: -2,
    minCoverage: 65,
    maxPositions: 6,
    maxPosPct: 0.12,
    cashReservePct: 0.15,
    maxBuysPerCycle: 2,
    stopLossPct: 6,
    takeProfitPct: 16,
    trailingTriggerPct: 8,
    trailingDropPct: 4,
    exitScoreThreshold: 4,
  };
}

const BOT_UNIVERSE = [
  // US Tech, AI, Semis & Software
  "NVDA", "AAPL", "MSFT", "AMZN", "GOOGL", "META", "AVGO", "AMD", "TSM", "ORCL",
  "CRM", "ADBE", "NFLX", "QCOM", "TXN", "MU", "NOW", "PLTR", "PANW", "CRWD",
  "UBER", "INTU", "AMAT", "KLAC", "LRCX",
  // US Healthcare, Finance, Consumer & Industrial
  "LLY", "UNH", "JNJ", "ABBV", "MRK", "TMO", "JPM", "V", "MA", "GS",
  "BLK", "BRK-B", "COST", "WMT", "HD", "MCD", "KO", "PEP", "PG", "XOM",
  "CVX", "CAT", "GE", "HON", "UNP",
  // Benelux (Amsterdam & Brussel)
  "ASML.AS", "AD.AS", "INGA.AS", "PRX.AS", "HEIA.AS", "WKL.AS", "ASM.AS", "BESI.AS",
  "AGS.BR", "ABI.BR", "UCB.BR", "KBC.BR", "SYENS.BR", "ACKB.BR",
  // Rest of Europe (DE, FR, CH, DK, UK, IT, ES)
  "SAP.DE", "SIE.DE", "ALV.DE", "DTE.DE", "MUV2.DE",
  "AIR.PA", "MC.PA", "TTE.PA", "OR.PA", "SU.PA", "SAN.PA", "RMS.PA",
  "NOVO-B.CO", "NESN.SW", "NOVN.SW", "ROG.SW",
  "AZN.L", "SHEL.L", "HSBA.L", "RACE.MI", "ITX.MC", "SAN.MC",
  // Defense, Aerospace & Space (US & EU) — 14 companies -> 100 total
  "LMT", "RTX", "NOC", "GD", "LHX", "KTOS", "RKLB",
  "RHM.DE", "BA.L", "HO.PA", "LDO.MI", "SAAB-B.ST", "HAG.DE", "RR.L",
];

let scanOffset = 0;

export async function runOmniBotCycle(): Promise<void> {
  const store = useTerminalStore.getState();
  if (store.botScanning) return;

  const isNl = store.language === "nl";
  const profile = getBotProfile(store.botRiskMode);
  store.setBotScanning(true);

  try {
    // 1. Fetch live multi-currency FX rates + benchmarks (^GSPC, ^STOXX)
    const [fxRates, sp500Candles, stoxxCandles] = await Promise.all([
      fetchLiveFxRates(),
      fetchCandles("^GSPC", "1d").catch(() => []),
      fetchCandles("^STOXX", "1d").catch(() => []),
    ]);
    const benchMap: Record<string, typeof sp500Candles> = {
      "^GSPC": sp500Candles,
      "^STOXX": stoxxCandles,
    };

    // Detect overall Market Regime via S&P 500 EMA20 vs EMA50
    let bearRegime = false;
    if (sp500Candles.length >= 55) {
      const ema20 = calculateEMA(sp500Candles, 20);
      const ema50 = calculateEMA(sp500Candles, 50);
      const lastSp = sp500Candles[sp500Candles.length - 1]?.close;
      const e20 = ema20[ema20.length - 1]?.value;
      const e50 = ema50[ema50.length - 1]?.value;
      if (lastSp && e20 && e50 && lastSp < e20 && e20 < e50) {
        bearRegime = true;
      }
    }

    // 2. Manage existing bot holdings (Stop-Loss, Trailing Take-Profit, Score Exit)
    const currentHoldings = [...useTerminalStore.getState().botHoldings];
    let totalHoldingsEur = 0;

    for (const pos of currentHoldings) {
      const sym = pos.symbol.toUpperCase();
      const [ov, candles, ins, fin, news] = await Promise.all([
        fetchCompanyOverview(sym).catch(() => null),
        fetchCandles(sym, "1d").catch(() => []),
        fetchCompanyInsights(sym).catch(() => null),
        fetchCompanyFinancials(sym).catch(() => null),
        fetchNews(sym).catch(() => []),
      ]);

      const curPrice =
        ov?.price || candles[candles.length - 1]?.close || pos.avgPrice;
      const benchSym = getBenchmarkForSymbol(sym).symbol;
      const omni = computeOmniScore({
        symbol: sym,
        candles,
        benchmarkCandles: benchMap[benchSym] ?? [],
        insights: ins,
        overview: ov,
        financials: fin,
        news,
        language: isNl ? "nl" : "en",
      });

      useTerminalStore.getState().updateBotHighWater(sym, curPrice);
      const effectiveHigh = Math.max(pos.highWaterPrice, curPrice);
      const pnlPct = ((curPrice - pos.avgPrice) / pos.avgPrice) * 100;
      const drawdownFromHigh =
        effectiveHigh > 0 ? ((curPrice - effectiveHigh) / effectiveHigh) * 100 : 0;
      const gainAtHigh =
        pos.avgPrice > 0 ? ((effectiveHigh - pos.avgPrice) / pos.avgPrice) * 100 : 0;

      const posCur = inferAssetCurrency(sym, ov?.currency || pos.currency);
      const curTotalEur = convertToEur(pos.quantity * curPrice, posCur, fxRates);
      const entryTotalEur = convertToEur(
        pos.quantity * pos.avgPrice,
        posCur,
        fxRates
      );
      const realizedPnlEur = curTotalEur - entryTotalEur;

      // Active mode thresholds apply dynamically
      const sl = profile.stopLossPct;
      const tp = profile.takeProfitPct;

      let exitReason: string | null = null;
      if (pnlPct <= -sl) {
        exitReason = isNl
          ? `Stop-Loss geraakt (${pnlPct.toFixed(1)}%)`
          : `Stop-Loss triggered (${pnlPct.toFixed(1)}%)`;
      } else if (pnlPct >= tp) {
        exitReason = isNl
          ? `Take-Profit doel bereikt (+${pnlPct.toFixed(1)}%)`
          : `Take-Profit target hit (+${pnlPct.toFixed(1)}%)`;
      } else if (
        gainAtHigh >= profile.trailingTriggerPct &&
        drawdownFromHigh <= -profile.trailingDropPct
      ) {
        exitReason = isNl
          ? `Trailing Stop (piek +${gainAtHigh.toFixed(1)}%, nu ${pnlPct.toFixed(1)}%)`
          : `Trailing Stop (peak +${gainAtHigh.toFixed(1)}%, now ${pnlPct.toFixed(1)}%)`;
      } else if (omni.score <= profile.exitScoreThreshold && candles.length >= 25) {
        exitReason = isNl
          ? `Omni Score gezakt naar ${omni.score}/10`
          : `Omni Score dropped to ${omni.score}/10`;
      }

      if (exitReason) {
        const ok = useTerminalStore.getState().executeBotSell({
          symbol: sym,
          price: curPrice,
          totalEur: curTotalEur,
          realizedPnlEur,
          realizedPnlPct: pnlPct,
          reason: exitReason,
          score: omni.score,
        });
        if (ok) {
          useTerminalStore.getState().appendBotLog({
            level: realizedPnlEur >= 0 ? "win" : "loss",
            symbol: sym,
            message: `${isNl ? "VERKOCHT" : "SOLD"} ${pos.quantity}x ${sym} @ ${curPrice.toFixed(2)} ${pos.currency} (${realizedPnlEur >= 0 ? "+" : ""}€${realizedPnlEur.toFixed(2)} / ${pnlPct >= 0 ? "+" : ""}${pnlPct.toFixed(1)}%) — ${exitReason}`,
          });
        }
      } else {
        totalHoldingsEur += curTotalEur;
      }
    }

    // 3. Scan for new high-conviction entries if capacity allows
    const refreshedState = useTerminalStore.getState();
    const heldSet = new Set(
      refreshedState.botHoldings.map((h) => h.symbol.toUpperCase())
    );
    const totalEquityEur = refreshedState.botCashEur + totalHoldingsEur;
    const minCashBuffer = totalEquityEur * profile.cashReservePct;

    if (bearRegime && profile.mode === "safe") {
      refreshedState.appendBotLog({
        level: "info",
        message: isNl
          ? "Safe-modus: S&P 500 onder EMA20/50 (risk-off regime) — nieuwe aankopen tijdelijk gepauzeerd."
          : "Safe mode: S&P 500 below EMA20/50 (risk-off regime) — new entries paused.",
      });
      refreshedState.setBotLastScanAt(Date.now());
      return;
    }

    if (
      heldSet.size >= profile.maxPositions ||
      refreshedState.botCashEur <= minCashBuffer + 150
    ) {
      refreshedState.appendBotLog({
        level: "info",
        message: isNl
          ? `Scan afgerond (${heldSet.size}/${profile.maxPositions} posities bezet, cash €${refreshedState.botCashEur.toFixed(0)}).`
          : `Scan complete (${heldSet.size}/${profile.maxPositions} positions open, cash €${refreshedState.botCashEur.toFixed(0)}).`,
      });
      refreshedState.setBotLastScanAt(Date.now());
      return;
    }

    const fullPool = Array.from(
      new Set([
        ...refreshedState.watchlist.map((w) => w.symbol.toUpperCase()),
        ...BOT_UNIVERSE,
      ])
    ).filter((s) => !heldSet.has(s) && !s.endsWith("USDT") && !s.startsWith("^"));

    // Rotate through 25 candidates per cycle in parallel (full 100-stock scan in ~4 cycles)
    const batch: string[] = [];
    for (let i = 0; i < Math.min(25, fullPool.length); i++) {
      batch.push(fullPool[(scanOffset + i) % fullPool.length]);
    }
    scanOffset = (scanOffset + batch.length) % Math.max(1, fullPool.length);

    const candidates: Array<{
      sym: string;
      name: string;
      price: number;
      currency: string;
      rankScore: number;
      omni: ReturnType<typeof computeOmniScore>;
    }> = [];

    const scanResults = await Promise.all(
      batch.map(async (sym) => {
        const [ov, candles, ins, fin, news] = await Promise.all([
          fetchCompanyOverview(sym).catch(() => null),
          fetchCandles(sym, "1d").catch(() => []),
          fetchCompanyInsights(sym).catch(() => null),
          fetchCompanyFinancials(sym).catch(() => null),
          fetchNews(sym).catch(() => []),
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
          financials: fin,
          news,
          language: isNl ? "nl" : "en",
        });

        return { sym, ov, ins, price, omni };
      })
    );

    for (const res of scanResults) {
      if (!res) continue;
      const { sym, ov, ins, price, omni } = res;
      let earningsTooClose = false;
      if (profile.mode !== "aggressive" && ins?.next_earnings_date) {
        const eTime = new Date(`${ins.next_earnings_date}T00:00:00`).getTime();
        const diffHours = (eTime - Date.now()) / (1000 * 60 * 60);
        if (diffHours >= -12 && diffHours <= 48) {
          earningsTooClose = true;
        }
      }
      const winOk =
        omni.historicalWinRate === null ||
        omni.historicalWinRate.winRatePct >= profile.minWinRate;
      const alphaOk =
        omni.benchmarkAlpha3m === null ||
        omni.benchmarkAlpha3m >= profile.minAlpha3m;
      const aggTechOrSent =
        profile.mode !== "aggressive" ||
        omni.subScores.technical >= 7 ||
        omni.subScores.sentiment >= 7;

      if (
        !earningsTooClose &&
        omni.score >= profile.minScore &&
        omni.subScores.technical >= profile.minTech &&
        omni.subScores.risk >= profile.minRisk &&
        omni.dataCoveragePct >= profile.minCoverage &&
        winOk &&
        alphaOk &&
        aggTechOrSent
      ) {
        const winBonus = omni.historicalWinRate
          ? (omni.historicalWinRate.winRatePct - 50) * 0.02
          : 0;
        const alphaBonus =
          omni.benchmarkAlpha3m !== null
            ? Math.max(-0.5, Math.min(0.8, omni.benchmarkAlpha3m * 0.04))
            : 0;
        candidates.push({
          sym,
          name: ov?.name || sym,
          price,
          currency: inferAssetCurrency(sym, ov?.currency),
          rankScore: omni.rawScore + winBonus + alphaBonus,
          omni,
        });
      } else if (omni.score >= profile.minScore - 1) {
        const skipWhy = earningsTooClose
          ? "Earnings binnen 48u"
          : omni.score < profile.minScore
            ? `Score ${omni.score}/10 (<${profile.minScore})`
            : omni.subScores.technical < profile.minTech
            ? `Tech ${omni.subScores.technical}/10 (<${profile.minTech})`
            : omni.subScores.risk < profile.minRisk
            ? `Stab ${omni.subScores.risk}/10 (<${profile.minRisk})`
            : !winOk
            ? `Win-rate ${omni.historicalWinRate?.winRatePct}%`
            : `Alpha ${omni.benchmarkAlpha3m?.toFixed(1)}%`;
        useTerminalStore.getState().appendBotLog({
          level: "skip",
          symbol: sym,
          message: `${sym} overgeslagen (${profile.mode}) — ${skipWhy}`,
        });
      }
    }

    candidates.sort((a, b) => b.rankScore - a.rankScore);

    let buysThisCycle = 0;
    let addedHoldingsEur = 0;
    for (const cand of candidates) {
      if (buysThisCycle >= profile.maxBuysPerCycle) break;
      const curState = useTerminalStore.getState();
      if (curState.botHoldings.length >= profile.maxPositions) break;

      const availForTrade = curState.botCashEur - minCashBuffer;
      // Volatility & regime-aware position sizing
      const stabFactor =
        cand.omni.subScores.risk >= 7
          ? 1.0
          : cand.omni.subScores.risk >= 5
          ? 0.85
          : 0.7;
      const regimeFactor = bearRegime ? 0.75 : 1.0;
      const targetBudgetEur = Math.min(
        totalEquityEur * profile.maxPosPct * stabFactor * regimeFactor,
        availForTrade
      );
      if (targetBudgetEur < 150) break;

      const priceInEur = convertToEur(cand.price, cand.currency, fxRates);
      if (priceInEur <= 0) continue;
      const qty = Math.max(
        0.01,
        Number((targetBudgetEur / priceInEur).toFixed(cand.price > 50 ? 2 : 4))
      );
      const totalEur = Number((qty * priceInEur).toFixed(2));
      if (totalEur > curState.botCashEur) continue;

      const topSig = cand.omni.signals.find((s) => s.type === "positive");
      const reason = `[${profile.mode.toUpperCase()}] Omni ${cand.omni.score}/10 (T:${cand.omni.subScores.technical} F:${cand.omni.subScores.fundamental} S:${cand.omni.subScores.sentiment})${
        cand.omni.historicalWinRate
          ? ` • Win ${cand.omni.historicalWinRate.winRatePct}%`
          : ""
      }${topSig ? ` • ${topSig.label}` : ""}`;

      const ok = curState.executeBotBuy({
        symbol: cand.sym,
        name: cand.name,
        quantity: qty,
        price: cand.price,
        currency: cand.currency,
        totalEur,
        stopLossPct: profile.stopLossPct,
        takeProfitPct: profile.takeProfitPct,
        entryScore: cand.omni.score,
        entryReason: reason,
      });

      if (ok) {
        buysThisCycle++;
        addedHoldingsEur += totalEur;
        useTerminalStore.getState().appendBotLog({
          level: "buy",
          symbol: cand.sym,
          message: `${isNl ? "GEKOCHT" : "BOUGHT"} ${qty}x ${cand.sym} @ ${cand.price.toFixed(2)} ${cand.currency} (€${totalEur.toFixed(0)}) — ${reason}`,
        });
      }
    }

    if (buysThisCycle === 0) {
      useTerminalStore.getState().appendBotLog({
        level: "info",
        message: isNl
          ? `${batch.length} aandelen gescand (${profile.mode}${bearRegime ? ", risk-off" : ""}) — geen nieuwe top-setups.`
          : `Scanned ${batch.length} stocks (${profile.mode}${bearRegime ? ", risk-off" : ""}) — no new top setups.`,
      });
    }

    const finalState = useTerminalStore.getState();
    const earliestTradeMs =
      finalState.botHistory.length > 0
        ? Math.min(...finalState.botHistory.map((t) => t.timestamp))
        : undefined;
    appendEquitySnapshot(
      "omnichart_bot_equity_curve",
      finalState.botCashEur + totalHoldingsEur + addedHoldingsEur,
      earliestTradeMs
    );
    finalState.setBotLastScanAt(Date.now());
  } finally {
    useTerminalStore.getState().setBotScanning(false);
  }
}
