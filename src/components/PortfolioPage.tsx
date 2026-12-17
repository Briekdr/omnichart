import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowUpRight,
  BarChart3,
  Bot,
  Briefcase,
  Coins,
  History,
  LineChart,
  PanelLeftClose,
  PanelLeftOpen,
  Pause,
  Pencil,
  PieChart,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Trash2,
  TrendingUp,
  Wallet,
  Check,
} from "lucide-react";
import {
  ColorType,
  IChartApi,
  UTCTimestamp,
  createChart,
} from "lightweight-charts";
import { useTerminalStore } from "../store/useTerminalStore";
import { getBotProfile, runOmniBotCycle } from "../services/omniBotEngine";
import { runDaytradeBotCycle } from "../services/daytradeBotEngine";
import { runNasdaqFundedBotCycle } from "../services/nasdaqFundedBotEngine";
import { AnimatedTickerNumber } from "./AnimatedTickerNumber";
import { Candle } from "../types/market";
import {
  computeOmniScore,
  getBenchmarkForSymbol,
  getOmniScoreColor,
  OmniScoreResult,
} from "../utils/omniScore";
import {
  convertCurrency,
  convertToEur,
  DEFAULT_FX_RATES,
  FX_PAIRS,
  FxRates,
  inferAssetCurrency,
} from "../utils/fx";
import { translateSector, TRANSLATIONS } from "../utils/i18n";
import { getTheme } from "../utils/themes";
import {
  CompanyInsights,
  fetchCandles,
  fetchCompanyInsights,
  fetchSymbolSectors,
  fetchWatchlistQuotes,
  searchSymbols,
  SymbolSearchResult,
} from "../services/marketData";

const ALLOC_COLORS = [
  "#2962ff",
  "#089981",
  "#a855f7",
  "#f59e0b",
  "#06b6d4",
  "#ec4899",
  "#f23645",
];

function getSectorExplanation(sectorKey: string, isNl: boolean): string {
  const s = sectorKey.trim().toLowerCase();
  const map: Record<string, { nl: string; en: string }> = {
    "financial services": {
      nl: "Banken, verzekeraars, betaalverwerkers, vermogensbeheerders en financiële dienstverleners.",
      en: "Banks, insurers, payment processors, asset managers, and financial institutions.",
    },
    "basic materials": {
      nl: "Chemiebedrijven, mijnbouw, metalen, bouwmaterialen en grondstoffenverwerking.",
      en: "Chemicals, mining, metals, forestry, and raw material producers.",
    },
    "consumer cyclical": {
      nl: "Luxe goederen, auto's, retail, toerisme en producten die meebewegen met de economie.",
      en: "Retail, automotive, luxury goods, travel, and discretionary consumer spending.",
    },
    "consumer defensive": {
      nl: "Supermarkten, voeding, dranken en huishoudproducten waar altijd vraag naar blijft.",
      en: "Food, beverages, household staples, and essential everyday goods.",
    },
    technology: {
      nl: "Software, halfgeleiders/chips, cloud, hardware, AI en IT-dienstverlening.",
      en: "Software, semiconductors, cloud computing, hardware, AI, and IT services.",
    },
    healthcare: {
      nl: "Farmacie, biotechnologie, medische apparatuur en zorginstellingen.",
      en: "Pharmaceuticals, biotechnology, medical devices, and healthcare providers.",
    },
    energy: {
      nl: "Olie- en gasproducenten, raffinaderijen, pijpleidingen en energie-infrastructuur.",
      en: "Oil & gas exploration, refining, pipelines, and energy infrastructure.",
    },
    industrials: {
      nl: "Machinebouw, lucht- en ruimtevaart, defensie, bouw en logistiek/transport.",
      en: "Machinery, aerospace, defense, construction, and transportation/logistics.",
    },
    "communication services": {
      nl: "Telecom, streaming, sociale media, entertainment en digitale advertenties.",
      en: "Telecom, streaming, social media, entertainment, and digital media.",
    },
    "real estate": {
      nl: "Vastgoedfondsen (REIT's), commercieel vastgoed, logistieke panden en woningen.",
      en: "Real estate investment trusts (REITs), commercial property, and development.",
    },
    utilities: {
      nl: "Elektriciteit, water, gasnetwerken en gereguleerde energie- en waterbedrijven.",
      en: "Electric, water, gas utilities, and regulated infrastructure networks.",
    },
    crypto: {
      nl: "Digitale activa en cryptomunten zoals Bitcoin, Ethereum en altcoins.",
      en: "Digital assets and cryptocurrencies such as Bitcoin, Ethereum, and altcoins.",
    },
    forex: {
      nl: "Valutaparen op de internationale wisselmarkt (bijv. EUR/USD, GBP/USD).",
      en: "Foreign exchange currency pairs traded globally (e.g. EUR/USD, GBP/USD).",
    },
    commodities: {
      nl: "Grondstoffen en futures zoals goud, zilver, ruwe olie en aardgas.",
      en: "Physical commodities and futures such as gold, silver, crude oil, and gas.",
    },
    stocks: {
      nl: "Beursgenoteerde aandelen en ETF's zonder specifieke subsector-indeling.",
      en: "Listed equities and ETFs without a specific subsector classification.",
    },
  };

  const hit = map[s];
  if (hit) return isNl ? hit.nl : hit.en;
  return isNl
    ? "Beleggingscategorie of sector op basis van actuele marktclassificatie."
    : "Investment category or sector based on live market classification.";
}

interface DonutSlice {
  label: string;
  value: number;
  color: string;
}

const DonutChart: React.FC<{
  slices: DonutSlice[];
  total: number;
  centerLabel: string;
}> = ({ slices, total, centerLabel }) => {
  const size = 168;
  const strokeWidth = 24;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;

  return (
    <div className="flex flex-col sm:flex-row items-center gap-6">
      <div className="relative shrink-0" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="-rotate-90">
          {slices.map((slice) => {
            const pct = total > 0 ? slice.value / total : 0;
            const dash = pct * circumference;
            const gap = circumference - dash;
            const currentOffset = offset;
            offset += dash;
            return (
              <circle
                key={slice.label}
                cx={size / 2}
                cy={size / 2}
                r={radius}
                fill="transparent"
                stroke={slice.color}
                strokeWidth={strokeWidth}
                strokeDasharray={`${dash} ${gap}`}
                strokeDashoffset={-currentOffset}
                strokeLinecap="butt"
              />
            );
          })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
          <span className="text-[11px] text-[var(--oc-muted)]">
            {centerLabel}
          </span>
          <span className="text-sm font-mono font-semibold">
            {slices.length}
          </span>
        </div>
      </div>

      <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-2.5 w-full">
        {slices.map((slice) => {
          const pct = total > 0 ? (slice.value / total) * 100 : 0;
          return (
            <div
              key={slice.label}
              className="flex items-center justify-between px-3 py-2 rounded-2xl bg-[var(--oc-elevated)] border border-[var(--oc-border)] text-xs"
            >
              <div className="flex items-center gap-2 min-w-0 pr-2">
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: slice.color }}
                />
                <span className="font-medium truncate">{slice.label}</span>
              </div>
              <span className="font-mono text-[var(--oc-muted)] shrink-0">
                {pct.toFixed(1)}%
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export const PortfolioPage: React.FC = () => {
  const {
    language,
    theme,
    portfolio,
    paperCashEur,
    paperHoldings,
    paperHistory,
    botEnabled,
    botRiskMode,
    botScanning,
    botLastScanAt,
    botCashEur,
    botHoldings,
    botHistory,
    botLogs,
    dayBotEnabled,
    dayBotScanning,
    dayBotLastScanAt,
    dayBotCashEur,
    dayBotHoldings,
    dayBotHistory,
    dayBotLogs,
    nqBotEnabled,
    nqBotScanning,
    nqBotLastScanAt,
    nqBotCashEur,
    nqBotDailyStartEur,
    nqBotStatus,
    nqBotAnalysis,
    nqBotHoldings,
    nqBotHistory,
    nqBotLogs,
    closePortfolio,
    addPortfolioHolding,
    removePortfolioHolding,
    executePaperTrade,
    resetPaperAccount,
    setBotEnabled,
    setBotRiskMode,
    executeBotSell,
    appendBotLog,
    resetBotAccount,
    setDayBotEnabled,
    executeDayBotSell,
    appendDayBotLog,
    resetDayBotAccount,
    setNqBotEnabled,
    executeNqBotSell,
    appendNqBotLog,
    resetNqBotAccount,
    setActiveSymbol,
    setActiveView,
    openCompanyDashboard,
  } = useTerminalStore();

  const [accountMode, setAccountMode] = useState<"real" | "paper" | "bot">(() => {
    const saved = localStorage.getItem("omnichart_portfolio_mode");
    if (saved === "paper") return "paper";
    if (saved === "bot") return "bot";
    return "real";
  });
  const [botType, setBotType] = useState<"swing" | "daytrade" | "nasdaq">(() => {
    const saved = localStorage.getItem("omnichart_bot_view_type");
    if (saved === "daytrade") return "daytrade";
    if (saved === "nasdaq") return "nasdaq";
    return "swing";
  });
  const switchBotType = (bt: "swing" | "daytrade" | "nasdaq") => {
    setBotType(bt);
    localStorage.setItem("omnichart_bot_view_type", bt);
  };
  const isDayBotView = accountMode === "bot" && botType === "daytrade";
  const isNqBotView = accountMode === "bot" && botType === "nasdaq";
  const curBotEnabled = isNqBotView
    ? nqBotEnabled
    : isDayBotView
    ? dayBotEnabled
    : botEnabled;
  const curBotScanning = isNqBotView
    ? nqBotScanning
    : isDayBotView
    ? dayBotScanning
    : botScanning;
  const curBotLastScanAt = isNqBotView
    ? nqBotLastScanAt
    : isDayBotView
    ? dayBotLastScanAt
    : botLastScanAt;
  const curBotCashEur = isNqBotView
    ? nqBotCashEur
    : isDayBotView
    ? dayBotCashEur
    : botCashEur;
  const curBotHoldings = isNqBotView
    ? nqBotHoldings
    : isDayBotView
    ? dayBotHoldings
    : botHoldings;
  const curBotHistory = isNqBotView
    ? nqBotHistory
    : isDayBotView
    ? dayBotHistory
    : botHistory;
  const curBotLogs = isNqBotView
    ? nqBotLogs
    : isDayBotView
    ? dayBotLogs
    : botLogs;

  const switchAccountMode = (mode: "real" | "paper" | "bot") => {
    setAccountMode(mode);
    localStorage.setItem("omnichart_portfolio_mode", mode);
    setPaperError(null);
  };
  const activeHoldings =
    accountMode === "bot"
      ? curBotHoldings
      : accountMode === "paper"
      ? paperHoldings
      : portfolio;

  const botStats = useMemo(() => {
    const sells = curBotHistory.filter((t) => t.side === "SELL");
    const wins = sells.filter((t) => (t.realizedPnlEur ?? 0) > 0).length;
    const losses = sells.filter((t) => (t.realizedPnlEur ?? 0) <= 0).length;
    const realizedEur = sells.reduce((s, t) => s + (t.realizedPnlEur ?? 0), 0);
    const winRatePct = sells.length > 0 ? Math.round((wins / sells.length) * 100) : null;
    return {
      closedCount: sells.length,
      wins,
      losses,
      realizedEur,
      winRatePct,
    };
  }, [curBotHistory]);

  const [paperSide, setPaperSide] = useState<"BUY" | "SELL">("BUY");
  const [paperError, setPaperError] = useState<string | null>(null);
  const [showPositionsDock, setShowPositionsDock] = useState(true);
  const [holdingNotes, setHoldingNotes] = useState<Record<string, string>>(() => {
    try {
      const raw = localStorage.getItem("omnichart_holding_notes");
      return raw ? (JSON.parse(raw) as Record<string, string>) : {};
    } catch {
      return {};
    }
  });
  const [editingNoteSym, setEditingNoteSym] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState("");
  const saveHoldingNote = (symbol: string, text: string) => {
    const key = symbol.toUpperCase();
    const trimmed = text.trim();
    const next = { ...holdingNotes };
    if (trimmed) {
      next[key] = trimmed;
    } else {
      delete next[key];
    }
    setHoldingNotes(next);
    localStorage.setItem("omnichart_holding_notes", JSON.stringify(next));
    setEditingNoteSym(null);
  };
  const [insightsBySym, setInsightsBySym] = useState<
    Record<string, CompanyInsights | null>
  >({});

  const t = TRANSLATIONS[language];
  const isNl = language === "nl";
  const activeTheme = getTheme(theme);
  const [closing, setClosing] = useState(false);

  const [symbolQuery, setSymbolQuery] = useState("");
  const [selectedName, setSelectedName] = useState("");
  const [searchResults, setSearchResults] = useState<SymbolSearchResult[]>([]);
  const [quantityInput, setQuantityInput] = useState("");
  const [avgPriceInput, setAvgPriceInput] = useState("");
  const [addingBusy, setAddingBusy] = useState(false);

  const [livePrices, setLivePrices] = useState<Record<string, number>>({});
  const [liveChanges, setLiveChanges] = useState<Record<string, number>>({});
  const [liveCurrencies, setLiveCurrencies] = useState<Record<string, string>>(
    {}
  );
  const [eurUsdRate, setEurUsdRate] = useState<number>(1.08);
  const [fxRates, setFxRates] = useState<FxRates>(DEFAULT_FX_RATES);
  const [displayCurrency, setDisplayCurrency] = useState<"EUR" | "USD">(() => {
    const saved = localStorage.getItem("omnichart_portfolio_currency");
    return saved === "USD" ? "USD" : "EUR";
  });
  const switchCurrency = (cur: "EUR" | "USD") => {
    setDisplayCurrency(cur);
    localStorage.setItem("omnichart_portfolio_currency", cur);
  };
  const curSymbol = displayCurrency === "EUR" ? "€" : "$";
  const convertAmount = (amount: number, fromCur?: string): number => {
    return convertCurrency(amount, fromCur || "USD", displayCurrency, fxRates);
  };
  const [sectorsMap, setSectorsMap] = useState<Record<string, string>>({});
  const [candlesBySym, setCandlesBySym] = useState<Record<string, Candle[]>>({});
  const [benchmarkCandles, setBenchmarkCandles] = useState<
    Record<string, Candle[]>
  >({});
  const [perfPeriod, setPerfPeriod] = useState<"1W" | "1M" | "YTD" | "1Y" | "ALL">(
    "ALL"
  );
  const chartContainerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const [allocView, setAllocView] = useState<"bar" | "pie">(() => {
    const saved = localStorage.getItem("omnichart_alloc_view");
    return saved === "pie" ? "pie" : "bar";
  });
  const [hoveredSector, setHoveredSector] = useState<string | null>(null);
  const [equityCurves, setEquityCurves] = useState<{
    paper: Array<{ time: number; value: number }>;
    bot: Array<{ time: number; value: number }>;
    daybot: Array<{ time: number; value: number }>;
    nqbot: Array<{ time: number; value: number }>;
  }>(() => {
    const loadCurve = (key: string) => {
      try {
        const raw = localStorage.getItem(key);
        return raw ? (JSON.parse(raw) as Array<{ time: number; value: number }>) : [];
      } catch {
        return [];
      }
    };
    return {
      paper: loadCurve("omnichart_paper_equity_curve"),
      bot: loadCurve("omnichart_bot_equity_curve"),
      daybot: loadCurve("omnichart_daybot_equity_curve"),
      nqbot: loadCurve("omnichart_nqbot_equity_curve"),
    };
  });

  const switchAllocView = (mode: "bar" | "pie") => {
    setAllocView(mode);
    localStorage.setItem("omnichart_alloc_view", mode);
  };

  const handleClose = () => {
    if (closing) return;
    setClosing(true);
    window.setTimeout(closePortfolio, 350);
  };

  // Autocomplete search for adding positions
  useEffect(() => {
    const q = symbolQuery.trim();
    if (q.length < 2) {
      setSearchResults([]);
      return;
    }
    let active = true;
    const timer = window.setTimeout(async () => {
      const res = await searchSymbols(q);
      if (active) setSearchResults(res.slice(0, 6));
    }, 220);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [symbolQuery]);

  // Fetch live prices + EURUSD=X rate for all active holdings
  useEffect(() => {
    let active = true;
    const syms = Array.from(
      new Set([...activeHoldings.map((p) => p.symbol), ...FX_PAIRS])
    );
    const refresh = async () => {
      const quotes = await fetchWatchlistQuotes(syms).catch(() => []);
      if (!active || quotes.length === 0) return;
      const map: Record<string, number> = {};
      const chgMap: Record<string, number> = {};
      const curMap: Record<string, string> = {};
      const nextFx: FxRates = { ...fxRates };
      let fxChanged = false;
      for (const q of quotes) {
        const u = q.symbol.toUpperCase();
        if (u === "EURUSD=X" && q.price > 0) {
          setEurUsdRate(q.price);
          nextFx.USD = q.price;
          fxChanged = true;
          continue;
        }
        if (u === "EURGBP=X" && q.price > 0) {
          nextFx.GBP = q.price;
          fxChanged = true;
          continue;
        }
        if (u === "EURCHF=X" && q.price > 0) {
          nextFx.CHF = q.price;
          fxChanged = true;
          continue;
        }
        if (u === "EURDKK=X" && q.price > 0) {
          nextFx.DKK = q.price;
          fxChanged = true;
          continue;
        }
        if (u === "EURSEK=X" && q.price > 0) {
          nextFx.SEK = q.price;
          fxChanged = true;
          continue;
        }
        map[u] = q.price;
        chgMap[u] = q.changePercent;
        if (q.currency) curMap[u] = q.currency;
      }
      if (fxChanged) setFxRates(nextFx);
      setLivePrices((prev) => ({ ...prev, ...map }));
      setLiveChanges((prev) => ({ ...prev, ...chgMap }));
      setLiveCurrencies((prev) => ({ ...prev, ...curMap }));
    };
    refresh();
    const timer = window.setInterval(refresh, 12000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [activeHoldings]);

  // Fetch sectors for all active holdings
  useEffect(() => {
    if (activeHoldings.length === 0) return;
    let active = true;
    const syms = Array.from(new Set(activeHoldings.map((p) => p.symbol)));
    fetchSymbolSectors(syms).then((map) => {
      if (active && Object.keys(map).length > 0) {
        setSectorsMap((prev) => ({ ...prev, ...map }));
      }
    });
    return () => {
      active = false;
    };
  }, [activeHoldings]);

  // Fetch live dividend insights for equity holdings
  useEffect(() => {
    if (activeHoldings.length === 0) return;
    const isEquity = (s: string) => {
      const u = s.toUpperCase();
      return (
        !u.endsWith("USDT") &&
        !u.endsWith("USDC") &&
        !u.endsWith("BUSD") &&
        !u.endsWith("=X") &&
        !u.endsWith("=F") &&
        !u.startsWith("^")
      );
    };
    const missing = Array.from(
      new Set(
        activeHoldings
          .map((p) => p.symbol.toUpperCase())
          .filter((u) => isEquity(u) && !(u in insightsBySym))
      )
    );
    if (missing.length === 0) return;
    let active = true;
    Promise.all(
      missing.map((sym) =>
        fetchCompanyInsights(sym)
          .then((res) => ({ sym, res }))
          .catch(() => ({ sym, res: null }))
      )
    ).then((items) => {
      if (!active) return;
      setInsightsBySym((prev) => {
        const next = { ...prev };
        for (const it of items) next[it.sym] = it.res;
        return next;
      });
    });
    return () => {
      active = false;
    };
  }, [activeHoldings, insightsBySym]);

  // Fetch daily candles for all active holdings
  useEffect(() => {
    if (activeHoldings.length === 0) {
      setCandlesBySym({});
      return;
    }
    let active = true;
    const syms = Array.from(
      new Set(activeHoldings.map((p) => p.symbol.toUpperCase()))
    );
    const benchSyms = Array.from(
      new Set(syms.map((s) => getBenchmarkForSymbol(s).symbol))
    );
    Promise.all([
      ...syms.map((sym) =>
        fetchCandles(sym, "1d")
          .then((c) => ({ sym, candles: c, isBench: false }))
          .catch(() => ({ sym, candles: [] as Candle[], isBench: false }))
      ),
      ...benchSyms.map((sym) =>
        fetchCandles(sym, "1d")
          .then((c) => ({ sym, candles: c, isBench: true }))
          .catch(() => ({ sym, candles: [] as Candle[], isBench: true }))
      ),
    ]).then((results) => {
      if (!active) return;
      const map: Record<string, Candle[]> = {};
      const bMap: Record<string, Candle[]> = {};
      for (const r of results) {
        if (r.isBench) bMap[r.sym] = r.candles;
        else map[r.sym] = r.candles;
      }
      setCandlesBySym(map);
      setBenchmarkCandles(bMap);
    });
    return () => {
      active = false;
    };
  }, [activeHoldings]);

  // Build currency-converted historical portfolio value curve
  // For Real Portfolio: historical value of holdings.
  // For Paper & Omni Bot: real equity curve since purchase / inception (starting at €10,000).
  const historySeries = useMemo(() => {
    if (accountMode === "paper" || accountMode === "bot") {
      const rawCurve =
        accountMode === "bot"
          ? isNqBotView
            ? equityCurves.nqbot
            : isDayBotView
            ? equityCurves.daybot
            : equityCurves.bot
          : equityCurves.paper;
      const startCap = isNqBotView ? 100000 : 10000;
      const trades = accountMode === "bot" ? curBotHistory : paperHistory;
      let holdingsEur = 0;
      for (const h of activeHoldings) {
        const u = h.symbol.toUpperCase();
        const px = livePrices[u] ?? h.avgPrice;
        const assetCur = inferAssetCurrency(
          u,
          (h as { currency?: string }).currency || liveCurrencies[u]
        );
        holdingsEur += convertToEur(h.quantity * px, assetCur, fxRates);
      }
      const curTotalEur =
        (accountMode === "bot" ? curBotCashEur : paperCashEur) + holdingsEur;
      const nowSec = Math.floor(Date.now() / 1000);

      let pts = [...rawCurve];
      if (pts.length === 0) {
        const earliestTs =
          trades.length > 0
            ? Math.floor(Math.min(...trades.map((t) => t.timestamp)) / 1000) - 60
            : nowSec - 60;
        pts = [
          { time: earliestTs, value: startCap },
          { time: Math.max(earliestTs + 10, nowSec), value: curTotalEur },
        ];
      } else {
        const last = pts[pts.length - 1];
        if (nowSec > last.time) {
          pts.push({ time: nowSec, value: curTotalEur });
        } else {
          pts[pts.length - 1] = { time: last.time, value: curTotalEur };
        }
      }
      return pts.map((pt) => ({
        time: pt.time,
        value: convertAmount(pt.value, "EUR"),
      }));
    }

    if (activeHoldings.length === 0 || Object.keys(candlesBySym).length === 0) {
      return [];
    }
    const dayMaps = new Map<string, Map<number, number>>();
    const allDays = new Set<number>();
    for (const [sym, candles] of Object.entries(candlesBySym)) {
      const m = new Map<number, number>();
      for (const c of candles) {
        const day = Math.floor(c.time / 86400) * 86400;
        m.set(day, c.close);
        allDays.add(day);
      }
      dayMaps.set(sym, m);
    }
    const sortedDays = Array.from(allDays).sort((a, b) => a - b);
    const lastKnown = new Map<string, number>();
    const series: Array<{ time: number; value: number }> = [];
    for (const day of sortedDays) {
      let total = 0;
      let hasAny = false;
      for (const h of activeHoldings) {
        const s = h.symbol.toUpperCase();
        const px = dayMaps.get(s)?.get(day);
        if (px !== undefined) {
          lastKnown.set(s, px);
        }
        const known = lastKnown.get(s);
        if (known !== undefined) {
          const assetCur =
            liveCurrencies[s] ||
            (s.endsWith(".BR") ||
            s.endsWith(".AS") ||
            s.endsWith(".PA") ||
            s.endsWith(".DE") ||
            s.endsWith(".MI") ||
            s.endsWith(".MC")
              ? "EUR"
              : "USD");
          total += convertAmount(known * h.quantity, assetCur);
          hasAny = true;
        }
      }
      if (hasAny && total > 0) {
        series.push({ time: day, value: total });
      }
    }
    return series;
  }, [
    accountMode,
    isDayBotView,
    isNqBotView,
    equityCurves,
    curBotHistory,
    paperHistory,
    curBotCashEur,
    paperCashEur,
    activeHoldings,
    candlesBySym,
    livePrices,
    liveCurrencies,
    displayCurrency,
    fxRates,
  ]);

  // Persist real-time equity snapshots for Paper & Bot modes
  useEffect(() => {
    if (accountMode !== "paper" && accountMode !== "bot") return;
    const curveSlot: "paper" | "bot" | "daybot" | "nqbot" =
      accountMode === "bot"
        ? isNqBotView
          ? "nqbot"
          : isDayBotView
          ? "daybot"
          : "bot"
        : "paper";
    const startCap = curveSlot === "nqbot" ? 100000 : 10000;
    const key =
      curveSlot === "nqbot"
        ? "omnichart_nqbot_equity_curve"
        : curveSlot === "daybot"
        ? "omnichart_daybot_equity_curve"
        : curveSlot === "bot"
        ? "omnichart_bot_equity_curve"
        : "omnichart_paper_equity_curve";
    const trades = accountMode === "bot" ? curBotHistory : paperHistory;
    let holdingsEur = 0;
    for (const h of activeHoldings) {
      const u = h.symbol.toUpperCase();
      const px = livePrices[u] ?? h.avgPrice;
      const assetCur = inferAssetCurrency(
        u,
        (h as { currency?: string }).currency || liveCurrencies[u]
      );
      holdingsEur += convertToEur(h.quantity * px, assetCur, fxRates);
    }
    const curTotalEur = Number(
      ((accountMode === "bot" ? curBotCashEur : paperCashEur) + holdingsEur).toFixed(2)
    );
    const nowSec = Math.floor(Date.now() / 1000);
    setEquityCurves((prev) => {
      const list = [...prev[curveSlot]];
      if (list.length === 0) {
        const earliestTs =
          trades.length > 0
            ? Math.floor(Math.min(...trades.map((t) => t.timestamp)) / 1000) - 60
            : nowSec - 60;
        list.push(
          { time: earliestTs, value: startCap },
          { time: Math.max(earliestTs + 10, nowSec), value: curTotalEur }
        );
      } else {
        const last = list[list.length - 1];
        if (nowSec - last.time >= 30 || Math.abs(curTotalEur - last.value) >= 0.25) {
          if (nowSec > last.time) {
            list.push({ time: nowSec, value: curTotalEur });
          } else {
            list[list.length - 1] = { time: last.time, value: curTotalEur };
          }
        } else {
          return prev;
        }
      }
      const trimmed = list.slice(-500);
      localStorage.setItem(key, JSON.stringify(trimmed));
      return { ...prev, [curveSlot]: trimmed };
    });
  }, [accountMode, isDayBotView, isNqBotView, activeHoldings, livePrices, liveCurrencies, fxRates, curBotCashEur, paperCashEur, curBotHistory.length, paperHistory.length]);

  const displayedHistory = useMemo(() => {
    if (historySeries.length < 2 || perfPeriod === "ALL") return historySeries;
    const latestTime = historySeries[historySeries.length - 1].time;
    let cutoff = 0;
    if (perfPeriod === "1W") cutoff = latestTime - 7 * 86400;
    else if (perfPeriod === "1M") cutoff = latestTime - 30 * 86400;
    else if (perfPeriod === "1Y") cutoff = latestTime - 365 * 86400;
    else if (perfPeriod === "YTD") {
      const yr = new Date(latestTime * 1000).getUTCFullYear();
      cutoff = Math.floor(Date.UTC(yr, 0, 1) / 1000);
    }
    const filtered = historySeries.filter((pt) => pt.time >= cutoff);
    return filtered.length >= 2 ? filtered : historySeries.slice(-2);
  }, [historySeries, perfPeriod]);

  // Render Lightweight Charts portfolio value chart
  useEffect(() => {
    const el = chartContainerRef.current;
    if (!el || displayedHistory.length === 0) return;

    const chart = createChart(el, {
      layout: {
        attributionLogo: false,
        background: { type: ColorType.Solid, color: activeTheme.surface },
        textColor: activeTheme.muted,
        fontSize: 11,
      },
      grid: {
        vertLines: { color: activeTheme.chartGrid },
        horzLines: { color: activeTheme.chartGrid },
      },
      rightPriceScale: { borderColor: activeTheme.border },
      timeScale: {
        borderColor: activeTheme.border,
        timeVisible: accountMode !== "real",
        secondsVisible: false,
        fixLeftEdge: true,
        fixRightEdge: true,
      },
      handleScroll: {
        mouseWheel: false,
        pressedMouseMove: false,
        horzTouchDrag: false,
        vertTouchDrag: false,
      },
      handleScale: {
        mouseWheel: false,
        pinch: false,
        axisPressedMouseMove: false,
      },
      autoSize: true,
    });
    chartRef.current = chart;

    const isPositive =
      displayedHistory.length >= 2 &&
      displayedHistory[displayedHistory.length - 1].value >=
        displayedHistory[0].value;
    const lineColor = isPositive ? "#089981" : "#f23645";

    const area = chart.addAreaSeries({
      lineColor,
      topColor: `${lineColor}44`,
      bottomColor: `${lineColor}05`,
      lineWidth: 2,
    });
    area.setData(
      displayedHistory.map((pt) => ({
        time: pt.time as UTCTimestamp,
        value: pt.value,
      }))
    );
    chart.timeScale().fitContent();

    return () => {
      chart.remove();
      chartRef.current = null;
    };
  }, [displayedHistory, activeTheme]);

  const enriched = useMemo(() => {
    return activeHoldings.map((h) => {
      const u = h.symbol.toUpperCase();
      const curPrice = livePrices[u] ?? h.avgPrice;
      const assetCur = inferAssetCurrency(
        u,
        (h as { currency?: string }).currency || liveCurrencies[u]
      );
      const invested = convertAmount(h.quantity * h.avgPrice, assetCur);
      const value = convertAmount(h.quantity * curPrice, assetCur);
      const pnl = value - invested;
      const pnlPct = invested > 0 ? (pnl / invested) * 100 : 0;
      const sector = sectorsMap[u] ?? "—";
      return {
        ...h,
        curPrice,
        assetCur,
        invested,
        value,
        pnl,
        pnlPct,
        sector,
      };
    });
  }, [activeHoldings, livePrices, liveCurrencies, sectorsMap, displayCurrency, eurUsdRate]);

  const dividendStats = useMemo(() => {
    const items: Array<{
      symbol: string;
      name: string;
      yieldPct: number;
      annualPayout: number;
      exDate: string | null;
    }> = [];
    let totalAnnual = 0;
    for (const item of enriched) {
      const ins = insightsBySym[item.symbol.toUpperCase()];
      const y = ins?.dividend_yield ?? 0;
      if (y > 0) {
        const annualPayout = item.value * (y / 100);
        totalAnnual += annualPayout;
        items.push({
          symbol: item.symbol,
          name: item.name,
          yieldPct: y,
          annualPayout,
          exDate: ins?.ex_dividend_date ?? null,
        });
      }
    }
    items.sort((a, b) => b.annualPayout - a.annualPayout);
    const totalVal = enriched.reduce((a, b) => a + b.value, 0);
    const weightedYield = totalVal > 0 ? (totalAnnual / totalVal) * 100 : 0;
    return {
      totalAnnual,
      monthlyAvg: totalAnnual / 12,
      weightedYield,
      items,
    };
  }, [enriched, insightsBySym]);

  const omniScoresBySym = useMemo(() => {
    const map: Record<string, OmniScoreResult> = {};
    for (const item of enriched) {
      const symUpper = item.symbol.toUpperCase();
      const benchSym = getBenchmarkForSymbol(symUpper).symbol;
      map[symUpper] = computeOmniScore({
        symbol: item.symbol,
        candles: candlesBySym[symUpper] ?? [],
        benchmarkCandles: benchmarkCandles[benchSym] ?? [],
        insights: insightsBySym[symUpper] ?? null,
        language: isNl ? "nl" : "en",
      });
    }
    return map;
  }, [enriched, candlesBySym, benchmarkCandles, insightsBySym, isNl]);

  const portfolioOmniStats = useMemo(() => {
    if (enriched.length === 0) return null;
    let totalWeight = 0;
    let weightedSum = 0;
    let techSum = 0;
    let fundSum = 0;
    let sentSum = 0;
    let riskSum = 0;
    let buyCount = 0;
    let holdCount = 0;
    let sellCount = 0;
    for (const item of enriched) {
      const res = omniScoresBySym[item.symbol.toUpperCase()];
      if (!res) continue;
      const w = item.value > 0 ? item.value : 1;
      totalWeight += w;
      weightedSum += res.score * w;
      techSum += res.subScores.technical * w;
      fundSum += res.subScores.fundamental * w;
      sentSum += res.subScores.sentiment * w;
      riskSum += res.subScores.risk * w;
      if (res.score >= 7) buyCount++;
      else if (res.score <= 3) sellCount++;
      else holdCount++;
    }
    if (totalWeight <= 0) return null;
    const avg = weightedSum / totalWeight;
    return {
      avgScore: Number(avg.toFixed(1)),
      roundedScore: Math.round(avg),
      technical: Number((techSum / totalWeight).toFixed(1)),
      fundamental: Number((fundSum / totalWeight).toFixed(1)),
      sentiment: Number((sentSum / totalWeight).toFixed(1)),
      risk: Number((riskSum / totalWeight).toFixed(1)),
      buyCount,
      holdCount,
      sellCount,
    };
  }, [enriched, omniScoresBySym]);

  const sectorBreakdown = useMemo(() => {
    const totalsBySector = new Map<string, number>();
    for (const item of enriched) {
      const sec = item.sector === "—" ? "..." : item.sector;
      totalsBySector.set(sec, (totalsBySector.get(sec) ?? 0) + item.value);
    }
    return Array.from(totalsBySector.entries())
      .map(([sector, value]) => ({ sector, value }))
      .sort((a, b) => b.value - a.value);
  }, [enriched]);

  const totals = useMemo(() => {
    const totalVal = enriched.reduce((a, b) => a + b.value, 0);
    const totalInv = enriched.reduce((a, b) => a + b.invested, 0);
    const totalPnl = totalVal - totalInv;
    const totalPnlPct = totalInv > 0 ? (totalPnl / totalInv) * 100 : 0;

    let todayPnl = 0;
    let prevTotalVal = 0;
    for (const item of enriched) {
      const chgPct = liveChanges[item.symbol.toUpperCase()] ?? 0;
      const prevVal =
        chgPct !== -100 ? item.value / (1 + chgPct / 100) : item.value;
      prevTotalVal += prevVal;
      todayPnl += item.value - prevVal;
    }
    const todayPct = prevTotalVal > 0 ? (todayPnl / prevTotalVal) * 100 : 0;

    const periodStat = (() => {
      if (displayedHistory.length < 2) {
        return { pnl: 0, pct: 0 };
      }
      const baseVal = displayedHistory[0].value;
      const latestVal = displayedHistory[displayedHistory.length - 1].value;
      const pnl = latestVal - baseVal;
      const pct = baseVal > 0 ? (pnl / baseVal) * 100 : 0;
      return { pnl, pct };
    })();

    return {
      totalVal,
      totalInv,
      totalPnl,
      totalPnlPct,
      todayPnl,
      todayPct,
      periodPnl: periodStat.pnl,
      periodPct: periodStat.pct,
    };
  }, [enriched, liveChanges, displayedHistory]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const qty = parseFloat(quantityInput);
    const rawSym = symbolQuery.trim();
    if (!rawSym || isNaN(qty) || qty <= 0) return;

    let finalSym = rawSym.toUpperCase();
    let finalName = selectedName || finalSym;

    if (searchResults.length > 0 && !selectedName) {
      finalSym = searchResults[0].symbol;
      finalName = searchResults[0].name;
    }

    let avg = parseFloat(avgPriceInput);
    if (isNaN(avg) || avg <= 0) {
      setAddingBusy(true);
      try {
        let current = livePrices[finalSym];
        if (!current) {
          const quotes = await fetchWatchlistQuotes([finalSym]).catch(() => []);
          if (quotes.length > 0 && quotes[0].price > 0) {
            current = quotes[0].price;
            setLivePrices((prev) => ({ ...prev, [finalSym]: current }));
          }
        }
        avg = current && current > 0 ? current : 0;
      } finally {
        setAddingBusy(false);
      }
      if (avg <= 0) return;
    }

    addPortfolioHolding(finalSym, finalName, qty, avg);
    setSymbolQuery("");
    setSelectedName("");
    setSearchResults([]);
    setQuantityInput("");
    setAvgPriceInput("");
  };

  // Auto-fetch live quote when typing/selecting a ticker in Paper Trading mode
  const resolvedTicketSym = useMemo(() => {
    const raw = symbolQuery.trim().toUpperCase();
    if (!raw) return "";
    if (searchResults.length > 0 && !selectedName) return searchResults[0].symbol;
    return raw;
  }, [symbolQuery, searchResults, selectedName]);

  useEffect(() => {
    if (accountMode !== "paper" || !resolvedTicketSym || resolvedTicketSym.length < 1) return;
    if (livePrices[resolvedTicketSym] && livePrices[resolvedTicketSym] > 0) return;
    let active = true;
    const timer = window.setTimeout(async () => {
      const quotes = await fetchWatchlistQuotes([resolvedTicketSym]).catch(() => []);
      if (!active || quotes.length === 0) return;
      const q = quotes[0];
      const u = q.symbol.toUpperCase();
      if (q.price > 0) {
        setLivePrices((prev) => ({ ...prev, [u]: q.price }));
        if (q.currency) {
          setLiveCurrencies((prev) => ({ ...prev, [u]: q.currency!.toUpperCase() }));
        }
      }
    }, 280);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [accountMode, resolvedTicketSym, livePrices]);

  const inferAssetCur = (sym: string) => {
    const u = sym.toUpperCase();
    return (
      liveCurrencies[u] ||
      (u.endsWith(".BR") ||
      u.endsWith(".AS") ||
      u.endsWith(".PA") ||
      u.endsWith(".DE") ||
      u.endsWith(".MI") ||
      u.endsWith(".MC")
        ? "EUR"
        : "USD")
    );
  };

  const handleQuickPaperSize = (pct: number) => {
    setPaperError(null);
    const sym = resolvedTicketSym;
    if (!sym) return;
    if (paperSide === "SELL") {
      const held = paperHoldings.find((p) => p.symbol.toUpperCase() === sym);
      if (!held) return;
      const q = pct === 1 ? held.quantity : Number((held.quantity * pct).toFixed(4));
      setQuantityInput(String(q));
      return;
    }
    const px = livePrices[sym];
    if (!px || px <= 0) return;
    const assetCur = inferAssetCur(sym);
    const pxEur = assetCur === "USD" ? px / eurUsdRate : px;
    if (pxEur <= 0) return;
    const maxQty = (paperCashEur * pct) / pxEur;
    const rounded = Math.floor(maxQty * 10000) / 10000;
    if (rounded > 0) setQuantityInput(String(rounded));
  };

  const handlePaperOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setPaperError(null);
    const qty = parseFloat(quantityInput);
    const rawSym = symbolQuery.trim();
    if (!rawSym || isNaN(qty) || qty <= 0) {
      setPaperError(
        isNl ? "Vul een geldig symbool en aantal in." : "Enter a valid symbol and quantity."
      );
      return;
    }

    let finalSym = rawSym.toUpperCase();
    let finalName = selectedName || finalSym;
    if (searchResults.length > 0 && !selectedName) {
      finalSym = searchResults[0].symbol;
      finalName = searchResults[0].name;
    }

    setAddingBusy(true);
    try {
      let current = livePrices[finalSym];
      let assetCur = liveCurrencies[finalSym];
      if (!current || current <= 0) {
        const quotes = await fetchWatchlistQuotes([finalSym]).catch(() => []);
        if (quotes.length > 0 && quotes[0].price > 0) {
          current = quotes[0].price;
          assetCur = quotes[0].currency?.toUpperCase() || inferAssetCur(finalSym);
          setLivePrices((prev) => ({ ...prev, [finalSym]: current! }));
          setLiveCurrencies((prev) => ({ ...prev, [finalSym]: assetCur! }));
        }
      }
      if (!current || current <= 0) {
        setPaperError(
          isNl
            ? `Geen live koers gevonden voor ${finalSym}.`
            : `No live quote found for ${finalSym}.`
        );
        return;
      }
      const cur = assetCur || inferAssetCur(finalSym);
      const priceEur = cur === "USD" ? current / eurUsdRate : current;
      const totalEur = priceEur * qty;

      const res = executePaperTrade({
        symbol: finalSym,
        name: finalName,
        side: paperSide,
        quantity: qty,
        price: current,
        currency: cur,
        totalEur,
      });

      if (!res.ok) {
        setPaperError(res.error || (isNl ? "Order mislukt." : "Order failed."));
        return;
      }

      setSymbolQuery("");
      setSelectedName("");
      setSearchResults([]);
      setQuantityInput("");
    } finally {
      setAddingBusy(false);
    }
  };

  const activeCashEur = accountMode === "bot" ? curBotCashEur : paperCashEur;
  const paperCashDisplay = convertAmount(activeCashEur, "EUR");
  const paperTotalAccountVal = totals.totalVal + paperCashDisplay;

  return (
    <div
      className={`fixed inset-0 z-40 h-screen w-screen bg-[var(--oc-bg)] text-[var(--oc-text)] flex flex-col overflow-hidden ${
        closing ? "portfolio-screen-out" : "portfolio-screen-in"
      }`}
    >
      {/* Top Bar */}
      <header className="h-20 px-10 border-b border-[var(--oc-border)] bg-[var(--oc-surface)] flex items-center justify-between shrink-0">
        <div className="flex items-center gap-4">
          <button
            onClick={handleClose}
            className="flex items-center gap-2 px-4 py-2 rounded-full bg-[var(--oc-elevated)] hover:opacity-90 border border-[var(--oc-border)] text-sm font-medium text-[var(--oc-text)] transition-transform active:scale-[0.97]"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{t.back}</span>
          </button>
          <div className="flex items-center gap-2.5">
            <Briefcase className="w-5 h-5 text-[var(--oc-accent)]" />
            <h1 className="text-lg font-semibold tracking-tight">
              {t.portfolio}
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          <button
            type="button"
            onClick={() => setShowPositionsDock((v) => !v)}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-medium transition ${
              showPositionsDock
                ? "bg-[var(--oc-elevated)] border-[var(--oc-accent)]/50 text-[var(--oc-text)]"
                : "bg-[var(--oc-elevated)] border-[var(--oc-border)] text-[var(--oc-muted)] hover:text-[var(--oc-text)]"
            }`}
            title={isNl ? "Posities & orders in/uitklappen" : "Toggle positions & orders panel"}
          >
            {showPositionsDock ? (
              <PanelLeftClose className="w-3.5 h-3.5 text-[var(--oc-accent)]" />
            ) : (
              <PanelLeftOpen className="w-3.5 h-3.5 text-[var(--oc-accent)]" />
            )}
            <span>
              {isNl ? "Posities" : "Positions"} ({enriched.length})
            </span>
          </button>

          <div className="flex items-center gap-1 p-1 rounded-full bg-[var(--oc-elevated)] border border-[var(--oc-border)] text-xs">
            <button
              type="button"
              onClick={() => switchAccountMode("real")}
              className={`px-3 py-1 rounded-full font-medium transition ${
                accountMode === "real"
                  ? "bg-[var(--oc-accent)] text-[var(--oc-accent-fg)] font-semibold"
                  : "text-[var(--oc-muted)] hover:text-[var(--oc-text)]"
              }`}
            >
              {isNl ? "Echt Portfolio" : "Real Portfolio"}
            </button>
            <button
              type="button"
              onClick={() => switchAccountMode("paper")}
              className={`px-3 py-1 rounded-full font-medium transition flex items-center gap-1.5 ${
                accountMode === "paper"
                  ? "bg-[#089981] text-white font-semibold"
                  : "text-[var(--oc-muted)] hover:text-[var(--oc-text)]"
              }`}
            >
              <Wallet className="w-3.5 h-3.5" />
              <span>Paper Trading</span>
            </button>
            <button
              type="button"
              onClick={() => switchAccountMode("bot")}
              className={`px-3 py-1 rounded-full font-medium transition flex items-center gap-1.5 ${
                accountMode === "bot"
                  ? "bg-[#2962ff] text-white font-semibold"
                  : "text-[var(--oc-muted)] hover:text-[var(--oc-text)]"
              }`}
            >
              <Bot className="w-3.5 h-3.5" />
              <span>Omni Bot</span>
              {(botEnabled || dayBotEnabled || nqBotEnabled) && (
                <span className="w-1.5 h-1.5 rounded-full bg-[#089981] animate-pulse" />
              )}
            </button>
          </div>

          <div className="flex items-center gap-1 p-1 rounded-full bg-[var(--oc-elevated)] border border-[var(--oc-border)] text-xs">
            <button
              type="button"
              onClick={() => switchCurrency("EUR")}
              className={`px-3 py-1 rounded-full font-mono transition ${
                displayCurrency === "EUR"
                  ? "bg-[var(--oc-accent)] text-[var(--oc-accent-fg)] font-semibold"
                  : "text-[var(--oc-muted)] hover:text-[var(--oc-text)]"
              }`}
            >
              € EUR
            </button>
            <button
              type="button"
              onClick={() => switchCurrency("USD")}
              className={`px-3 py-1 rounded-full font-mono transition ${
                displayCurrency === "USD"
                  ? "bg-[var(--oc-accent)] text-[var(--oc-accent-fg)] font-semibold"
                  : "text-[var(--oc-muted)] hover:text-[var(--oc-text)]"
              }`}
            >
              $ USD
            </button>
          </div>

          <span className="text-sm text-[var(--oc-muted)] hidden sm:inline">
            {t.portfolioSubtitle}
          </span>
        </div>
      </header>

      {/* Split Workspace: Collapsible Left Positions/Orders Dock + Right Analytics */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {showPositionsDock && (
          <aside className="w-[360px] xl:w-[410px] border-r border-[var(--oc-border)] bg-[var(--oc-surface)]/45 overflow-y-auto p-5 space-y-4 shrink-0">
            {/* Order Ticket / Add Position */}
            {accountMode === "real" ? (
              <form
                onSubmit={handleAdd}
                className="rounded-3xl bg-[var(--oc-surface)] border border-[var(--oc-border)] p-4 space-y-2.5"
              >
                <div className="text-[11px] font-semibold text-[var(--oc-muted)] uppercase tracking-wider">
                  {t.addPosition}
                </div>
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-[var(--oc-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={symbolQuery}
                    onChange={(e) => {
                      setSymbolQuery(e.target.value);
                      setSelectedName("");
                    }}
                    placeholder={t.tickerPlaceholder}
                    className="w-full bg-[var(--oc-elevated)] border border-[var(--oc-border)] focus:border-[var(--oc-accent)] rounded-xl pl-9 pr-3 py-2 text-xs font-mono outline-none"
                  />
                  {searchResults.length > 0 && (
                    <div className="absolute left-0 right-0 top-10 bg-[var(--oc-surface)] border border-[var(--oc-border)] rounded-2xl shadow-2xl z-50 max-h-52 overflow-y-auto p-1.5">
                      {searchResults.map((r) => (
                        <button
                          key={`${r.symbol}-${r.exchange}`}
                          type="button"
                          onClick={() => {
                            setSymbolQuery(r.symbol);
                            setSelectedName(r.name);
                            setSearchResults([]);
                          }}
                          className="w-full flex items-center justify-between px-3 py-2 rounded-xl hover:bg-[var(--oc-elevated)] text-left text-xs"
                        >
                          <span className="font-mono font-semibold">{r.symbol}</span>
                          <span className="text-[var(--oc-muted)] truncate ml-2">
                            {r.name}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={quantityInput}
                    onChange={(e) => setQuantityInput(e.target.value)}
                    placeholder={t.quantity}
                    className="w-full bg-[var(--oc-elevated)] border border-[var(--oc-border)] focus:border-[var(--oc-accent)] rounded-xl px-3 py-2 text-xs font-mono outline-none"
                  />
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={avgPriceInput}
                    onChange={(e) => setAvgPriceInput(e.target.value)}
                    placeholder={t.avgBuyPriceOptional}
                    className="w-full bg-[var(--oc-elevated)] border border-[var(--oc-border)] focus:border-[var(--oc-accent)] rounded-xl px-3 py-2 text-xs font-mono outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={addingBusy}
                  className="w-full flex items-center justify-center gap-1.5 py-2 px-4 rounded-xl bg-[var(--oc-accent)] text-[var(--oc-accent-fg)] hover:opacity-90 disabled:opacity-50 text-xs font-semibold transition"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{addingBusy ? "..." : t.open}</span>
                </button>
              </form>
            ) : accountMode === "bot" ? (
              <div className="rounded-3xl bg-[var(--oc-surface)] border border-[var(--oc-border)] p-4 space-y-3">
                {/* Clean Switcher between Swing, Daytrade & Nasdaq 100K (all can run together!) */}
                <div className="flex items-center gap-1 p-1 rounded-full bg-[var(--oc-bg)] border border-[var(--oc-border)] text-[10px]">
                  <button
                    type="button"
                    onClick={() => switchBotType("swing")}
                    className={`flex-1 py-1 rounded-full font-semibold transition flex items-center justify-center gap-1 ${
                      botType === "swing"
                        ? "bg-[var(--oc-elevated)] text-[var(--oc-text)] shadow-sm"
                        : "text-[var(--oc-muted)] hover:text-[var(--oc-text)]"
                    }`}
                  >
                    <span>Swing</span>
                    {botEnabled && (
                      <span className="w-1.5 h-1.5 rounded-full bg-[#089981] animate-pulse" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => switchBotType("daytrade")}
                    className={`flex-1 py-1 rounded-full font-semibold transition flex items-center justify-center gap-1 ${
                      botType === "daytrade"
                        ? "bg-[var(--oc-elevated)] text-[var(--oc-text)] shadow-sm"
                        : "text-[var(--oc-muted)] hover:text-[var(--oc-text)]"
                    }`}
                  >
                    <span>Day 24/7</span>
                    {dayBotEnabled && (
                      <span className="w-1.5 h-1.5 rounded-full bg-[#089981] animate-pulse" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => switchBotType("nasdaq")}
                    className={`flex-1 py-1 rounded-full font-semibold transition flex items-center justify-center gap-1 ${
                      botType === "nasdaq"
                        ? "bg-[var(--oc-elevated)] text-[var(--oc-text)] shadow-sm"
                        : "text-[var(--oc-muted)] hover:text-[var(--oc-text)]"
                    }`}
                  >
                    <span>NQ 100K</span>
                    {nqBotEnabled && (
                      <span className="w-1.5 h-1.5 rounded-full bg-[#089981] animate-pulse" />
                    )}
                  </button>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Bot className="w-4 h-4 text-[var(--oc-accent)]" />
                    <span className="text-xs font-semibold">
                      {isNqBotView
                        ? "Nasdaq 100K Funded"
                        : isDayBotView
                        ? "Omni Daytrade Bot"
                        : "Omni Swing Bot"}
                    </span>
                  </div>
                  <button
                    type="button"
                    disabled={isNqBotView && nqBotStatus === "breached"}
                    onClick={() =>
                      isNqBotView
                        ? setNqBotEnabled(!nqBotEnabled)
                        : isDayBotView
                        ? setDayBotEnabled(!dayBotEnabled)
                        : setBotEnabled(!botEnabled)
                    }
                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold transition disabled:opacity-50 ${
                      curBotEnabled
                        ? "bg-[#089981]/15 text-[#089981] border border-[#089981]/40"
                        : "bg-[var(--oc-elevated)] text-[var(--oc-muted)] border border-[var(--oc-border)] hover:text-[var(--oc-text)]"
                    }`}
                  >
                    {curBotEnabled ? (
                      <>
                        <Pause className="w-3 h-3" />
                        <span>{isNl ? "Actief" : "Running"}</span>
                      </>
                    ) : (
                      <>
                        <Play className="w-3 h-3" />
                        <span>{isNl ? "Start Bot" : "Start Bot"}</span>
                      </>
                    )}
                  </button>
                </div>

                {isNqBotView ? (
                  <div className="text-[11px] text-[var(--oc-muted)] leading-relaxed">
                    {isNl
                      ? "100K Prop-Challenge op Nasdaq (NQ=F, QQQ & NDX). 8s 1m/5m/15m quant-scalps • Target +8% • Max Daily DD -4% • Max DD -8%."
                      : "100K Prop-Challenge on Nasdaq (NQ=F, QQQ & NDX). 8s 1m/5m/15m quant scalps • Target +8% • Max Daily DD -4% • Max DD -8%."}
                  </div>
                ) : !isDayBotView ? (
                  <>
                    <div className="flex items-center gap-1 p-1 rounded-full bg-[var(--oc-elevated)] border border-[var(--oc-border)] text-[11px]">
                      {(
                        [
                          { id: "safe", label: "Safe", activeCls: "bg-[#089981] text-white" },
                          { id: "balanced", label: "Balanced", activeCls: "bg-[#2962ff] text-white" },
                          { id: "aggressive", label: "Aggressive", activeCls: "bg-[#f59e0b] text-[#090c12]" },
                        ] as const
                      ).map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => setBotRiskMode(m.id)}
                          className={`flex-1 py-1 rounded-full font-semibold transition ${
                            botRiskMode === m.id
                              ? m.activeCls
                              : "text-[var(--oc-muted)] hover:text-[var(--oc-text)]"
                          }`}
                        >
                          {m.label}
                        </button>
                      ))}
                    </div>

                    {(() => {
                      const prof = getBotProfile(botRiskMode);
                      return (
                        <div className="text-[11px] text-[var(--oc-muted)] leading-relaxed">
                          {isNl
                            ? `100 aandelen • Score ≥ ${prof.minScore}/10 • Win ≥ ${prof.minWinRate}% • Max ${prof.maxPositions} posities (${Math.round(prof.maxPosPct * 100)}%) • SL -${prof.stopLossPct}% / TP +${prof.takeProfitPct}%.`
                            : `100 stocks • Score ≥ ${prof.minScore}/10 • Win ≥ ${prof.minWinRate}% • Max ${prof.maxPositions} positions (${Math.round(prof.maxPosPct * 100)}%) • SL -${prof.stopLossPct}% / TP +${prof.takeProfitPct}%.`}
                        </div>
                      );
                    })()}
                  </>
                ) : (
                  <div className="text-[11px] text-[var(--oc-muted)] leading-relaxed">
                    {isNl
                      ? "Snelle 10s scan (5m + 1h MTF-filter) op open markten & 24/7 Crypto. Dynamische ATR SL/TP, Break-Even Protect, BTC-filter & 30m cooldown."
                      : "Fast 10s scan (5m + 1h MTF filter) on open markets & 24/7 Crypto. Dynamic ATR SL/TP, Break-Even Protect, BTC filter & 30m cooldown."}
                  </div>
                )}

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={curBotScanning}
                    onClick={() =>
                      isNqBotView
                        ? runNasdaqFundedBotCycle(true)
                        : isDayBotView
                        ? runDaytradeBotCycle(true)
                        : runOmniBotCycle()
                    }
                    className="flex-1 py-2 rounded-full bg-[var(--oc-accent)] hover:opacity-90 disabled:opacity-50 text-[var(--oc-accent-fg)] text-xs font-semibold flex items-center justify-center gap-1.5 transition"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 ${curBotScanning ? "animate-spin" : ""}`}
                    />
                    <span>
                      {curBotScanning
                        ? isNl
                          ? "Scannen..."
                          : "Scanning..."
                        : isNl
                        ? "Nu Scannen & Handelen"
                        : "Scan & Trade Now"}
                    </span>
                  </button>
                </div>

                {curBotLastScanAt && (
                  <div className="text-[10px] font-mono text-[var(--oc-muted)] text-center">
                    {isNl ? "Laatste scan:" : "Last scan:"}{" "}
                    {new Date(curBotLastScanAt).toLocaleTimeString()}
                  </div>
                )}
              </div>
            ) : (
              <form
                onSubmit={handlePaperOrder}
                className="rounded-3xl bg-[var(--oc-surface)] border border-[var(--oc-border)] p-4 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-[var(--oc-muted)] uppercase tracking-wider">
                    {isNl ? "Paper Order" : "Paper Order"}
                  </span>
                  <div className="flex items-center gap-1 p-0.5 rounded-full bg-[var(--oc-elevated)] border border-[var(--oc-border)] text-[11px]">
                    <button
                      type="button"
                      onClick={() => {
                        setPaperSide("BUY");
                        setPaperError(null);
                      }}
                      className={`px-2.5 py-0.5 rounded-full font-semibold transition ${
                        paperSide === "BUY"
                          ? "bg-[#089981] text-white"
                          : "text-[var(--oc-muted)] hover:text-[var(--oc-text)]"
                      }`}
                    >
                      {isNl ? "Koop" : "Buy"}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPaperSide("SELL");
                        setPaperError(null);
                      }}
                      className={`px-2.5 py-0.5 rounded-full font-semibold transition ${
                        paperSide === "SELL"
                          ? "bg-[#f23645] text-white"
                          : "text-[var(--oc-muted)] hover:text-[var(--oc-text)]"
                      }`}
                    >
                      {isNl ? "Verkoop" : "Sell"}
                    </button>
                  </div>
                </div>

                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-[var(--oc-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={symbolQuery}
                    onChange={(e) => {
                      setSymbolQuery(e.target.value);
                      setSelectedName("");
                      setPaperError(null);
                    }}
                    placeholder={t.tickerPlaceholder}
                    className="w-full bg-[var(--oc-elevated)] border border-[var(--oc-border)] focus:border-[var(--oc-accent)] rounded-xl pl-9 pr-3 py-2 text-xs font-mono outline-none"
                  />
                  {searchResults.length > 0 && (
                    <div className="absolute left-0 right-0 top-10 bg-[var(--oc-surface)] border border-[var(--oc-border)] rounded-2xl shadow-2xl z-50 max-h-52 overflow-y-auto p-1.5">
                      {searchResults.map((r) => (
                        <button
                          key={`${r.symbol}-${r.exchange}`}
                          type="button"
                          onClick={() => {
                            setSymbolQuery(r.symbol);
                            setSelectedName(r.name);
                            setSearchResults([]);
                            setPaperError(null);
                          }}
                          className="w-full flex items-center justify-between px-3 py-2 rounded-xl hover:bg-[var(--oc-elevated)] text-left text-xs"
                        >
                          <span className="font-mono font-semibold">{r.symbol}</span>
                          <span className="text-[var(--oc-muted)] truncate ml-2">
                            {r.name}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {resolvedTicketSym && livePrices[resolvedTicketSym] > 0 && (
                  <div className="text-[11px] font-mono px-3 py-1 rounded-xl bg-[var(--oc-elevated)] border border-[var(--oc-border)] flex items-center justify-between">
                    <span className="text-[var(--oc-muted)]">Live {resolvedTicketSym}:</span>
                    <strong>
                      {livePrices[resolvedTicketSym].toFixed(2)}{" "}
                      {inferAssetCur(resolvedTicketSym)}
                    </strong>
                  </div>
                )}

                <div className="grid grid-cols-12 gap-1.5 items-center">
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={quantityInput}
                    onChange={(e) => {
                      setQuantityInput(e.target.value);
                      setPaperError(null);
                    }}
                    placeholder={t.quantity}
                    className="col-span-5 bg-[var(--oc-elevated)] border border-[var(--oc-border)] focus:border-[var(--oc-accent)] rounded-xl px-3 py-2 text-xs font-mono outline-none"
                  />
                  <div className="col-span-7 flex items-center gap-1">
                    {[0.25, 0.5, 1].map((pct) => (
                      <button
                        key={pct}
                        type="button"
                        onClick={() => handleQuickPaperSize(pct)}
                        className="flex-1 py-2 rounded-xl bg-[var(--oc-elevated)] hover:opacity-80 border border-[var(--oc-border)] text-[11px] font-mono font-medium transition"
                      >
                        {pct * 100}%
                      </button>
                    ))}
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={addingBusy}
                  className={`w-full py-2 px-4 rounded-xl text-white hover:opacity-90 disabled:opacity-50 text-xs font-semibold transition ${
                    paperSide === "BUY" ? "bg-[#089981]" : "bg-[#f23645]"
                  }`}
                >
                  {addingBusy
                    ? "..."
                    : paperSide === "BUY"
                    ? isNl
                      ? "Koop tegen live koers"
                      : "Buy at live price"
                    : isNl
                    ? "Verkoop tegen live koers"
                    : "Sell at live price"}
                </button>

                {paperError && (
                  <div className="text-[11px] text-[#f23645] bg-[#f23645]/10 border border-[#f23645]/25 rounded-xl px-3 py-1.5">
                    {paperError}
                  </div>
                )}
              </form>
            )}

            {/* Purchased Positions (Always visible at top-left!) */}
            <div className="rounded-3xl bg-[var(--oc-surface)] border border-[var(--oc-border)] overflow-hidden">
              <div className="px-4 py-3 border-b border-[var(--oc-border)] flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--oc-muted)]">
                  {accountMode === "paper"
                    ? isNl
                      ? "Gekochte Bedrijven"
                      : "Paper Holdings"
                    : isNl
                    ? "Posities"
                    : "Holdings"}
                </span>
                <span className="text-[11px] font-mono text-[var(--oc-muted)]">
                  {enriched.length}
                </span>
              </div>

              {enriched.length === 0 ? (
                <div className="p-6 text-center text-xs text-[var(--oc-muted)]">
                  {t.noPositions}
                </div>
              ) : (
                <div className="divide-y divide-[var(--oc-border)]">
                  {enriched.map((item, idx) => {
                    const isUp = item.pnl >= 0;
                    const symUpper = item.symbol.toUpperCase();
                    const dayChg = liveChanges[symUpper] ?? null;
                    const dayIsUp = (dayChg ?? 0) >= 0;
                    const weightPct =
                      totals.totalVal > 0
                        ? (item.value / totals.totalVal) * 100
                        : 0;
                    const accentColor = ALLOC_COLORS[idx % ALLOC_COLORS.length];
                    const cleanTicker = symUpper.split(".")[0];
                    const badgeText = cleanTicker.slice(0, 3);
                    const divYield = insightsBySym[symUpper]?.dividend_yield ?? 0;
                    const sectorLabel =
                      item.sector && item.sector !== "—"
                        ? translateSector(item.sector, language)
                        : null;
                    const personalNote = holdingNotes[symUpper] ?? "";
                    const isEditingNote = editingNoteSym === symUpper;

                    return (
                      <div
                        key={item.id}
                        className="px-4 py-3.5 hover:bg-[var(--oc-elevated)]/55 transition space-y-2.5"
                      >
                        {/* Top row: Company avatar + clickable name + live value & P&L */}
                        <div className="flex items-start justify-between gap-2.5">
                          <div className="flex items-start gap-2.5 min-w-0">
                            <button
                              type="button"
                              onClick={() =>
                                openCompanyDashboard(item.symbol, item.name)
                              }
                              title={
                                isNl
                                  ? `Open ${item.name} dashboard`
                                  : `Open ${item.name} dashboard`
                              }
                              style={{
                                backgroundColor: `${accentColor}1c`,
                                borderColor: `${accentColor}45`,
                                color: accentColor,
                              }}
                              className="w-9 h-9 rounded-xl border flex items-center justify-center font-mono font-bold text-[11px] shrink-0 hover:scale-105 transition"
                            >
                              {badgeText}
                            </button>

                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() =>
                                    openCompanyDashboard(item.symbol, item.name)
                                  }
                                  className="text-left group min-w-0 flex items-center gap-1"
                                >
                                  <span className="font-mono font-semibold text-xs group-hover:text-[var(--oc-accent)] transition truncate">
                                    {item.symbol}
                                  </span>
                                  <ArrowUpRight className="w-3 h-3 text-[var(--oc-muted)] opacity-0 group-hover:opacity-100 group-hover:text-[var(--oc-accent)] transition shrink-0" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setActiveSymbol(item.symbol, item.name);
                                    setActiveView("terminal");
                                  }}
                                  title={isNl ? "Open Pro Chart" : "Open Pro Chart"}
                                  className="p-0.5 rounded text-[var(--oc-muted)] hover:text-[var(--oc-accent)] transition shrink-0"
                                >
                                  <LineChart className="w-3 h-3" />
                                </button>
                                {(() => {
                                  if (isDayBotView || isNqBotView) {
                                    const dayScore =
                                      (item as { entryScore?: number }).entryScore ?? 7;
                                    const osColor = getOmniScoreColor(dayScore);
                                    const tfTag = isNqBotView ? "1m" : "5m";
                                    return (
                                      <span
                                        title={`${tfTag} Quant Entry Score ${dayScore}/10`}
                                        style={{
                                          backgroundColor: `${osColor}1a`,
                                          borderColor: `${osColor}40`,
                                          color: osColor,
                                        }}
                                        className="px-1.5 py-0.5 rounded-md border font-mono text-[10px] font-bold leading-none shrink-0"
                                      >
                                        {tfTag} {dayScore}/10
                                      </span>
                                    );
                                  }
                                  const os = omniScoresBySym[symUpper];
                                  if (!os) return null;
                                  const osColor = getOmniScoreColor(os.score);
                                  return (
                                    <span
                                      title={`Omni Score ${os.score}/10 (${os.ratingLabel}) • T:${os.subScores.technical} F:${os.subScores.fundamental} S:${os.subScores.sentiment} R:${os.subScores.risk}`}
                                      style={{
                                        backgroundColor: `${osColor}1a`,
                                        borderColor: `${osColor}40`,
                                        color: osColor,
                                      }}
                                      className="px-1.5 py-0.5 rounded-md border font-mono text-[10px] font-bold leading-none shrink-0"
                                    >
                                      {os.score}/10
                                    </span>
                                  );
                                })()}
                              </div>
                              <div className="text-[11px] text-[var(--oc-muted)] truncate max-w-[165px]">
                                {item.name}
                              </div>
                            </div>
                          </div>

                          <div className="text-right font-mono shrink-0">
                            <div className="text-xs font-semibold">
                              <AnimatedTickerNumber
                                value={item.value}
                                prefix={`${curSymbol} `}
                                decimals={2}
                              />
                            </div>
                            <div
                              className={`text-[11px] font-semibold ${
                                isUp ? "text-[#089981]" : "text-[#f23645]"
                              }`}
                            >
                              <AnimatedTickerNumber
                                value={item.pnl}
                                signed
                                decimals={2}
                                flashOnChange={false}
                              />{" "}
                              ({item.pnlPct.toFixed(1)}%)
                            </div>
                            {dayChg !== null && (
                              <div
                                className={`text-[10px] ${
                                  dayIsUp ? "text-[#089981]/85" : "text-[#f23645]/85"
                                }`}
                              >
                                {isNl ? "Vandaag" : "Today"} {dayIsUp ? "+" : ""}
                                {dayChg.toFixed(2)}%
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Personal position breakdown: shares, avg entry vs live price & weight bar */}
                        <div className="rounded-xl bg-[var(--oc-bg)]/55 border border-[var(--oc-border)]/70 px-2.5 py-2 space-y-1.5">
                          <div className="flex items-center justify-between text-[10px] font-mono">
                            <span className="text-[var(--oc-text)] font-medium">
                              {item.quantity} {isNl ? "st." : "sh."}
                              <span className="text-[var(--oc-muted)]"> • </span>
                              <span className="text-[var(--oc-muted)]">
                                {isNl ? "GAK" : "Avg"} {item.avgPrice.toFixed(2)}
                              </span>
                              <span className="text-[var(--oc-muted)]"> → </span>
                              <span>
                                {item.curPrice.toFixed(2)} {item.assetCur}
                              </span>
                            </span>
                            <span className="text-[var(--oc-muted)] font-semibold">
                              {weightPct.toFixed(1)}%
                            </span>
                          </div>
                          <div className="h-1 w-full rounded-full bg-[var(--oc-border)]/70 overflow-hidden">
                            <div
                              className="h-full rounded-full transition-all duration-300"
                              style={{
                                width: `${Math.min(100, Math.max(3, weightPct))}%`,
                                backgroundColor: accentColor,
                              }}
                            />
                          </div>
                        </div>

                        {/* Sector & Dividend pills */}
                        {(sectorLabel || divYield > 0) && (
                          <div className="flex flex-wrap items-center gap-1.5">
                            {sectorLabel && (
                              <span className="px-2 py-0.5 rounded-full bg-[var(--oc-elevated)] border border-[var(--oc-border)] text-[10px] text-[var(--oc-muted)] truncate max-w-[165px]">
                                {sectorLabel}
                              </span>
                            )}
                            {divYield > 0 && (
                              <span className="px-2 py-0.5 rounded-full bg-[#089981]/10 border border-[#089981]/25 text-[10px] font-mono font-medium text-[#089981]">
                                Div {divYield.toFixed(1)}%
                              </span>
                            )}
                          </div>
                        )}

                        {/* Personal investment note / thesis */}
                        {isEditingNote ? (
                          <form
                            onSubmit={(e) => {
                              e.preventDefault();
                              saveHoldingNote(symUpper, noteDraft);
                            }}
                            className="flex items-center gap-1.5"
                          >
                            <input
                              type="text"
                              autoFocus
                              value={noteDraft}
                              onChange={(e) => setNoteDraft(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === "Escape") setEditingNoteSym(null);
                              }}
                              placeholder={
                                isNl
                                  ? "Jouw reden / koersdoel..."
                                  : "Your thesis / target..."
                              }
                              className="flex-1 min-w-0 px-2.5 py-1 rounded-lg bg-[var(--oc-bg)] border border-[var(--oc-accent)]/60 text-[11px] text-[var(--oc-text)] placeholder:text-[var(--oc-muted)] focus:outline-none"
                            />
                            <button
                              type="submit"
                              className="p-1 rounded-lg bg-[var(--oc-accent)] text-[var(--oc-accent-fg)] hover:opacity-90 transition"
                              title={isNl ? "Opslaan" : "Save"}
                            >
                              <Check className="w-3 h-3" />
                            </button>
                          </form>
                        ) : (
                          <div className="flex items-center justify-between gap-2 pt-0.5">
                            <button
                              type="button"
                              onClick={() => {
                                setNoteDraft(personalNote);
                                setEditingNoteSym(symUpper);
                              }}
                              className="flex items-center gap-1.5 text-left min-w-0 text-[11px] text-[var(--oc-muted)] hover:text-[var(--oc-text)] transition group"
                            >
                              <Pencil className="w-3 h-3 shrink-0 opacity-60 group-hover:opacity-100" />
                              <span className="truncate italic">
                                {personalNote
                                  ? personalNote
                                  : isNl
                                    ? "Persoonlijke notitie toevoegen..."
                                    : "Add personal note..."}
                              </span>
                            </button>

                            <div className="flex items-center gap-1 shrink-0">
                              {accountMode === "bot" ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const realEur =
                                      displayCurrency === "EUR"
                                        ? item.value
                                        : item.value / eurUsdRate;
                                    const invEur =
                                      displayCurrency === "EUR"
                                        ? item.invested
                                        : item.invested / eurUsdRate;
                                    const pnlEur = realEur - invEur;
                                    const sellFn = isNqBotView
                                      ? executeNqBotSell
                                      : isDayBotView
                                      ? executeDayBotSell
                                      : executeBotSell;
                                    const logFn = isNqBotView
                                      ? appendNqBotLog
                                      : isDayBotView
                                      ? appendDayBotLog
                                      : appendBotLog;
                                    const ok = sellFn({
                                      symbol: symUpper,
                                      price: item.curPrice,
                                      totalEur: realEur,
                                      realizedPnlEur: pnlEur,
                                      realizedPnlPct: item.pnlPct,
                                      reason: isNl ? "Handmatig gesloten" : "Manual close",
                                      score: omniScoresBySym[symUpper]?.score ?? 5,
                                    });
                                    if (ok) {
                                      logFn({
                                        level: pnlEur >= 0 ? "win" : "loss",
                                        symbol: symUpper,
                                        message: `${isNl ? "HANDMATIG GESLOTEN" : "MANUAL CLOSE"} ${symUpper} (${pnlEur >= 0 ? "+" : ""}€${pnlEur.toFixed(2)})`,
                                      });
                                    }
                                  }}
                                  className="px-2 py-0.5 rounded-full bg-[#f23645]/10 text-[#f23645] hover:bg-[#f23645]/20 text-[10px] font-semibold transition"
                                >
                                  {isNl ? "Sluit" : "Close"}
                                </button>
                              ) : accountMode === "paper" ? (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setPaperSide("BUY");
                                      setSymbolQuery(item.symbol);
                                      setSelectedName(item.name);
                                      setQuantityInput("");
                                      setPaperError(null);
                                    }}
                                    className="px-2 py-0.5 rounded-full bg-[#089981]/10 text-[#089981] hover:bg-[#089981]/20 text-[10px] font-semibold transition"
                                  >
                                    +{isNl ? "Bij" : "Buy"}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setPaperSide("SELL");
                                      setSymbolQuery(item.symbol);
                                      setSelectedName(item.name);
                                      setQuantityInput(String(item.quantity));
                                      setPaperError(null);
                                    }}
                                    className="px-2 py-0.5 rounded-full bg-[#f23645]/10 text-[#f23645] hover:bg-[#f23645]/20 text-[10px] font-semibold transition"
                                  >
                                    {isNl ? "Verkoop" : "Sell"}
                                  </button>
                                </>
                              ) : (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setSymbolQuery(item.symbol);
                                      setSelectedName(item.name);
                                      setAvgPriceInput(item.curPrice.toFixed(2));
                                      setQuantityInput("");
                                    }}
                                    className="px-2 py-0.5 rounded-full bg-[var(--oc-accent)]/12 text-[var(--oc-accent)] hover:bg-[var(--oc-accent)]/20 text-[10px] font-semibold transition"
                                  >
                                    +{isNl ? "Bij" : "Add"}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => removePortfolioHolding(item.id)}
                                    className="p-1 rounded-full text-[var(--oc-muted)] hover:text-[#f23645] hover:bg-[#f23645]/10 transition"
                                    title={isNl ? "Verwijderen" : "Remove"}
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Compact Bot Trade History inside Left Dock */}
            {accountMode === "bot" && curBotHistory.length > 0 && (
              <div className="rounded-3xl bg-[var(--oc-surface)] border border-[var(--oc-border)] p-4 space-y-2.5">
                <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--oc-muted)]">
                  <History className="w-3.5 h-3.5" />
                  <span>
                    {isNqBotView
                      ? "Nasdaq 100K Orders"
                      : isDayBotView
                      ? "Daytrade Orders"
                      : "Swing Orders"}
                  </span>
                </div>
                <div className="divide-y divide-[var(--oc-border)]">
                  {curBotHistory.slice(0, 10).map((tr) => (
                    <div key={tr.id} className="py-2 space-y-0.5 text-[11px] font-mono">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span
                            className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${
                              tr.side === "BUY"
                                ? "bg-[#089981]/15 text-[#089981]"
                                : "bg-[#f23645]/15 text-[#f23645]"
                            }`}
                          >
                            {tr.side === "BUY" ? (isNl ? "KOOP" : "BUY") : isNl ? "VERK" : "SELL"}
                          </span>
                          <span className="font-semibold truncate">{tr.symbol}</span>
                          <span className="text-[var(--oc-muted)] truncate">
                            {tr.quantity}×{tr.price.toFixed(2)}
                          </span>
                        </div>
                        {tr.side === "SELL" && typeof tr.realizedPnlEur === "number" ? (
                          <span
                            className={`font-semibold shrink-0 ${
                              tr.realizedPnlEur >= 0 ? "text-[#089981]" : "text-[#f23645]"
                            }`}
                          >
                            {tr.realizedPnlEur >= 0 ? "+" : ""}€{tr.realizedPnlEur.toFixed(2)}
                          </span>
                        ) : (
                          <span className="font-semibold shrink-0">
                            €{tr.totalEur.toFixed(0)}
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] font-sans text-[var(--oc-muted)] truncate">
                        {tr.reason}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Compact Paper History inside Left Dock */}
            {accountMode === "paper" && paperHistory.length > 0 && (
              <div className="rounded-3xl bg-[var(--oc-surface)] border border-[var(--oc-border)] p-4 space-y-2.5">
                <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--oc-muted)]">
                  <History className="w-3.5 h-3.5" />
                  <span>{isNl ? "Recente Orders" : "Recent Orders"}</span>
                </div>
                <div className="divide-y divide-[var(--oc-border)]">
                  {paperHistory.slice(0, 8).map((tr) => (
                    <div
                      key={tr.id}
                      className="flex items-center justify-between gap-2 py-2 text-[11px] font-mono"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`px-1.5 py-0.5 rounded text-[9px] font-semibold shrink-0 ${
                            tr.side === "BUY"
                              ? "bg-[#089981]/15 text-[#089981]"
                              : "bg-[#f23645]/15 text-[#f23645]"
                          }`}
                        >
                          {tr.side === "BUY"
                            ? isNl
                              ? "KOOP"
                              : "BUY"
                            : isNl
                            ? "VERK"
                            : "SELL"}
                        </span>
                        <span className="font-semibold truncate">{tr.symbol}</span>
                        <span className="text-[var(--oc-muted)] truncate">
                          {tr.quantity}×{tr.price.toFixed(2)}
                        </span>
                      </div>
                      <span className="font-semibold shrink-0">
                        €{tr.totalEur.toFixed(0)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </aside>
        )}

        {/* Right Scrollable Analytics Area */}
        <div className="flex-1 overflow-y-auto px-8 py-7">
          <div className="max-w-[1280px] w-full mx-auto space-y-6">
          {/* Summary KPI Cards */}
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-3xl bg-[var(--oc-surface)] border border-[var(--oc-border)] p-5">
              <div className="text-xs text-[var(--oc-muted)]">
                {accountMode === "bot"
                  ? isNl
                    ? "Bot Accountwaarde"
                    : "Bot Account Value"
                  : accountMode === "paper"
                  ? isNl
                    ? "Totale Oefenwaarde"
                    : "Paper Account Value"
                  : t.totalValue}
              </div>
              <div className="text-3xl font-mono font-semibold mt-1.5">
                <AnimatedTickerNumber
                  value={
                    accountMode === "paper" || accountMode === "bot"
                      ? paperTotalAccountVal
                      : totals.totalVal
                  }
                  prefix={`${curSymbol} `}
                  decimals={2}
                />
              </div>
              {(accountMode === "paper" || accountMode === "bot") && (
                <div className="text-[11px] font-mono text-[var(--oc-muted)] mt-1">
                  {isNl ? "Posities" : "Holdings"}:{" "}
                  <AnimatedTickerNumber
                    value={totals.totalVal}
                    prefix={`${curSymbol} `}
                    decimals={2}
                    flashOnChange={false}
                  />
                </div>
              )}
            </div>

            <div className="rounded-3xl bg-[var(--oc-surface)] border border-[var(--oc-border)] p-5">
              <div className="text-xs text-[var(--oc-muted)] flex items-center gap-1.5">
                <span
                  className={`w-2 h-2 rounded-full animate-pulse ${
                    totals.todayPnl >= 0 ? "bg-[#089981]" : "bg-[#f23645]"
                  }`}
                />
                <span>{isNl ? "Vandaag (Live)" : "Today (Live)"}</span>
              </div>
              <div
                className={`text-2xl sm:text-3xl font-mono font-semibold mt-1.5 flex items-center gap-2 ${
                  totals.todayPnl >= 0 ? "text-[#089981]" : "text-[#f23645]"
                }`}
              >
                <AnimatedTickerNumber
                  value={totals.todayPnl}
                  prefix={curSymbol}
                  signed
                  decimals={2}
                />
                <span className="text-sm px-2.5 py-0.5 rounded-full bg-current/10">
                  <AnimatedTickerNumber
                    value={totals.todayPct}
                    suffix="%"
                    signed
                    decimals={2}
                    flashOnChange={false}
                  />
                </span>
              </div>
            </div>

            {accountMode === "paper" || accountMode === "bot" ? (
              <div className="rounded-3xl bg-[var(--oc-surface)] border border-[var(--oc-border)] p-5">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs text-[var(--oc-muted)]">
                    {isNl ? "Beschikbaar Cash" : "Available Cash"}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (accountMode === "bot") {
                        if (isNqBotView) {
                          resetNqBotAccount();
                          localStorage.removeItem("omnichart_nqbot_equity_curve");
                          setEquityCurves((prev) => ({ ...prev, nqbot: [] }));
                        } else if (isDayBotView) {
                          resetDayBotAccount();
                          localStorage.removeItem("omnichart_daybot_equity_curve");
                          setEquityCurves((prev) => ({ ...prev, daybot: [] }));
                        } else {
                          resetBotAccount();
                          localStorage.removeItem("omnichart_bot_equity_curve");
                          setEquityCurves((prev) => ({ ...prev, bot: [] }));
                        }
                      } else {
                        resetPaperAccount();
                        localStorage.removeItem("omnichart_paper_equity_curve");
                        setEquityCurves((prev) => ({ ...prev, paper: [] }));
                      }
                      setPaperError(null);
                    }}
                    title={
                      isNqBotView
                        ? isNl
                          ? "Reset naar €100.000"
                          : "Reset to €100,000"
                        : isNl
                        ? "Reset naar €10.000"
                        : "Reset to €10,000"
                    }
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[var(--oc-elevated)] hover:opacity-80 border border-[var(--oc-border)] text-[10px] font-medium text-[var(--oc-muted)] hover:text-[var(--oc-text)] transition"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>{isNqBotView ? "Reset €100k" : "Reset €10k"}</span>
                  </button>
                </div>
                <div className="text-3xl font-mono font-semibold mt-1.5 text-[#089981]">
                  <AnimatedTickerNumber
                    value={paperCashDisplay}
                    prefix={`${curSymbol} `}
                    decimals={2}
                  />
                </div>
              </div>
            ) : (
              <div className="rounded-3xl bg-[var(--oc-surface)] border border-[var(--oc-border)] p-5">
                <div className="text-xs text-[var(--oc-muted)]">
                  {t.totalInvested}
                </div>
                <div className="text-3xl font-mono font-semibold mt-1.5">
                  <AnimatedTickerNumber
                    value={totals.totalInv}
                    prefix={`${curSymbol} `}
                    decimals={2}
                    flashOnChange={false}
                  />
                </div>
              </div>
            )}

            <div className="rounded-3xl bg-[var(--oc-surface)] border border-[var(--oc-border)] p-5">
              <div className="text-xs text-[var(--oc-muted)]">{t.totalPnL}</div>
              <div
                className={`text-2xl sm:text-3xl font-mono font-semibold mt-1.5 flex items-center gap-2 ${
                  totals.totalPnl >= 0 ? "text-[#089981]" : "text-[#f23645]"
                }`}
              >
                <AnimatedTickerNumber
                  value={totals.totalPnl}
                  prefix={curSymbol}
                  signed
                  decimals={2}
                />
                <span className="text-sm px-2.5 py-0.5 rounded-full bg-current/10">
                  <AnimatedTickerNumber
                    value={totals.totalPnlPct}
                    suffix="%"
                    signed
                    decimals={2}
                    flashOnChange={false}
                  />
                </span>
              </div>
            </div>
          </div>

          {/* Nasdaq 100K Funded Challenge & Live 7-Factor Quant Matrix */}
          {isNqBotView && (
            <div className="grid lg:grid-cols-12 gap-4">
              {(() => {
                const eqEur =
                  displayCurrency === "EUR"
                    ? paperTotalAccountVal
                    : paperTotalAccountVal / fxRates.USD;
                const profitFromStart = eqEur - 100000;
                const profitPct = (profitFromStart / 100000) * 100;
                const targetProgress = Math.max(
                  0,
                  Math.min(100, (profitFromStart / 8000) * 100)
                );
                const dailyDdPct =
                  nqBotDailyStartEur > 0
                    ? ((eqEur - nqBotDailyStartEur) / nqBotDailyStartEur) * 100
                    : 0;
                const totalDdLeft = Math.max(0, 8 + profitPct);
                const dailyDdLeft = Math.max(0, 4 + dailyDdPct);
                return (
                  <div className="lg:col-span-5 rounded-3xl bg-[var(--oc-surface)] border border-[var(--oc-border)] p-5 space-y-3.5">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-semibold">
                        {isNl ? "100K Funded Challenge" : "100K Funded Challenge"}
                      </span>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold ${
                          nqBotStatus === "funded"
                            ? "bg-[#089981]/15 text-[#089981]"
                            : nqBotStatus === "breached"
                            ? "bg-[#f23645]/15 text-[#f23645]"
                            : "bg-[#2962ff]/15 text-[#2962ff]"
                        }`}
                      >
                        {nqBotStatus === "funded"
                          ? "FUNDED PASSED"
                          : nqBotStatus === "breached"
                          ? "BREACHED"
                          : "CHALLENGE ACTIVE"}
                      </span>
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs font-mono">
                        <span className="text-[var(--oc-muted)]">
                          {isNl ? "Doel (+8% / €108k)" : "Target (+8% / €108k)"}
                        </span>
                        <span className="font-semibold">
                          {profitFromStart >= 0 ? "+" : ""}€
                          {profitFromStart.toFixed(0)} ({profitPct >= 0 ? "+" : ""}
                          {profitPct.toFixed(2)}%)
                        </span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-[var(--oc-border)] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[#089981] transition-all duration-500"
                          style={{ width: `${targetProgress}%` }}
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5 text-xs font-mono">
                      <div className="p-2.5 rounded-2xl bg-[var(--oc-bg)]/60 border border-[var(--oc-border)]">
                        <div className="text-[10px] text-[var(--oc-muted)]">
                          Daily DD Room (-4%)
                        </div>
                        <div
                          className={`font-semibold mt-0.5 ${
                            dailyDdLeft < 1.2 ? "text-[#f23645]" : "text-[var(--oc-text)]"
                          }`}
                        >
                          {dailyDdLeft.toFixed(2)}% left
                        </div>
                      </div>
                      <div className="p-2.5 rounded-2xl bg-[var(--oc-bg)]/60 border border-[var(--oc-border)]">
                        <div className="text-[10px] text-[var(--oc-muted)]">
                          Max DD Room (-8%)
                        </div>
                        <div
                          className={`font-semibold mt-0.5 ${
                            totalDdLeft < 2.5 ? "text-[#f23645]" : "text-[var(--oc-text)]"
                          }`}
                        >
                          {totalDdLeft.toFixed(2)}% left
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })()}

              <div className="lg:col-span-7 rounded-3xl bg-[var(--oc-surface)] border border-[var(--oc-border)] p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold">
                    {isNl ? "Live Nasdaq Quant Matrix" : "Live Nasdaq Quant Matrix"}
                  </span>
                  {nqBotAnalysis && (
                    <span className="text-xs font-mono text-[var(--oc-muted)]">
                      {nqBotAnalysis.symbol} @ {nqBotAnalysis.price.toFixed(2)} •{" "}
                      <strong className="text-[var(--oc-text)]">
                        {nqBotAnalysis.score}/10 ({nqBotAnalysis.verdict})
                      </strong>
                    </span>
                  )}
                </div>

                {!nqBotAnalysis ? (
                  <div className="py-6 text-xs text-[var(--oc-muted)] text-center">
                    {isNl
                      ? "Start de Nasdaq 100K bot of klik op 'Nu Scannen & Handelen' voor live 1m/5m/15m berekeningen."
                      : "Start the Nasdaq 100K bot or click 'Scan & Trade Now' for live 1m/5m/15m calculations."}
                  </div>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs font-mono">
                    {[
                      {
                        k: "1m / 5m / 15m",
                        v: `${nqBotAnalysis.ema1m} · ${nqBotAnalysis.ema5m} · ${nqBotAnalysis.ema15m}`,
                        good:
                          nqBotAnalysis.ema1m === "BULL" &&
                          nqBotAnalysis.ema5m === "BULL",
                      },
                      {
                        k: "VWAP Dist.",
                        v: `${nqBotAnalysis.vwapDistPct >= 0 ? "+" : ""}${nqBotAnalysis.vwapDistPct}%`,
                        good: nqBotAnalysis.vwapDistPct >= 0,
                      },
                      {
                        k: "1m RSI / MACD",
                        v: `${nqBotAnalysis.rsi1m} • ${nqBotAnalysis.macdSlope}`,
                        good:
                          nqBotAnalysis.rsi1m >= 46 &&
                          nqBotAnalysis.rsi1m <= 70 &&
                          nqBotAnalysis.macdSlope !== "NEG",
                      },
                      {
                        k: "Vol / Eff / ATR",
                        v: `${nqBotAnalysis.volRatio}× • ${nqBotAnalysis.efficiency} • ${nqBotAnalysis.atrPct}%`,
                        good:
                          nqBotAnalysis.volRatio >= 1.0 &&
                          nqBotAnalysis.efficiency >= 0.22,
                      },
                    ].map((cell) => (
                      <div
                        key={cell.k}
                        className="p-2.5 rounded-2xl bg-[var(--oc-bg)]/60 border border-[var(--oc-border)]"
                      >
                        <div className="text-[10px] text-[var(--oc-muted)]">
                          {cell.k}
                        </div>
                        <div
                          className={`text-[11px] font-semibold mt-1 truncate ${
                            cell.good ? "text-[#089981]" : "text-[var(--oc-text)]"
                          }`}
                        >
                          {cell.v}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Omni Bot Track Record & Live Decision Log */}
          {accountMode === "bot" && (
            <div className="grid lg:grid-cols-12 gap-4">
              <div className="lg:col-span-5 rounded-3xl bg-[var(--oc-surface)] border border-[var(--oc-border)] p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-sm font-semibold">
                    <Bot className="w-4 h-4 text-[var(--oc-accent)]" />
                    <span>{isNl ? "Bot Track Record" : "Bot Track Record"}</span>
                  </div>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-mono font-semibold ${
                      curBotEnabled
                        ? "bg-[#089981]/15 text-[#089981]"
                        : "bg-[var(--oc-elevated)] text-[var(--oc-muted)]"
                    }`}
                  >
                    {curBotEnabled ? "LIVE" : isNl ? "PAUZE" : "PAUSED"}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-3 text-center">
                  <div className="p-3 rounded-2xl bg-[var(--oc-bg)]/60 border border-[var(--oc-border)]">
                    <div className="text-[10px] text-[var(--oc-muted)]">
                      {isNl ? "Win-rate" : "Win-rate"}
                    </div>
                    <div className="text-lg font-mono font-bold mt-0.5">
                      {botStats.winRatePct !== null ? `${botStats.winRatePct}%` : "—"}
                    </div>
                  </div>
                  <div className="p-3 rounded-2xl bg-[var(--oc-bg)]/60 border border-[var(--oc-border)]">
                    <div className="text-[10px] text-[var(--oc-muted)]">
                      {isNl ? "Wins / Loss" : "Wins / Loss"}
                    </div>
                    <div className="text-lg font-mono font-bold mt-0.5">
                      <span className="text-[#089981]">{botStats.wins}</span>
                      <span className="text-[var(--oc-muted)]">/</span>
                      <span className="text-[#f23645]">{botStats.losses}</span>
                    </div>
                  </div>
                  <div className="p-3 rounded-2xl bg-[var(--oc-bg)]/60 border border-[var(--oc-border)]">
                    <div className="text-[10px] text-[var(--oc-muted)]">
                      {isNl ? "Gerealiseerd" : "Realized"}
                    </div>
                    <div
                      className={`text-lg font-mono font-bold mt-0.5 ${
                        botStats.realizedEur >= 0 ? "text-[#089981]" : "text-[#f23645]"
                      }`}
                    >
                      {botStats.realizedEur >= 0 ? "+" : ""}€
                      {botStats.realizedEur.toFixed(0)}
                    </div>
                  </div>
                </div>
              </div>

              <div className="lg:col-span-7 rounded-3xl bg-[var(--oc-surface)] border border-[var(--oc-border)] p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold">
                    {isNl ? "Live Bot Beslissingslog" : "Live Bot Decision Log"}
                  </span>
                  <span className="text-[11px] font-mono text-[var(--oc-muted)]">
                    {curBotLogs.length} events
                  </span>
                </div>

                {curBotLogs.length === 0 ? (
                  <div className="py-6 text-xs text-[var(--oc-muted)] text-center">
                    {isNl
                      ? "Klik op 'Start Bot' of 'Nu Scannen & Handelen' om de eerste marktscan te starten."
                      : "Click 'Start Bot' or 'Scan & Trade Now' to run the first market scan."}
                  </div>
                ) : (
                  <div className="max-h-[168px] overflow-y-auto divide-y divide-[var(--oc-border)]/60 pr-1">
                    {curBotLogs.slice(0, 25).map((log) => (
                      <div
                        key={log.id}
                        className="py-1.5 flex items-start justify-between gap-3 text-xs"
                      >
                        <div className="flex items-start gap-2 min-w-0">
                          <span
                            className={`mt-1.5 w-1.5 h-1.5 rounded-full shrink-0 ${
                              log.level === "buy"
                                ? "bg-[#2962ff]"
                                : log.level === "win"
                                ? "bg-[#089981]"
                                : log.level === "loss"
                                ? "bg-[#f23645]"
                                : "bg-[var(--oc-muted)]"
                            }`}
                          />
                          <span className="text-[var(--oc-text)] leading-snug">
                            {log.message}
                          </span>
                        </div>
                        <span className="text-[10px] font-mono text-[var(--oc-muted)] shrink-0">
                          {new Date(log.timestamp).toLocaleTimeString([], {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Portfolio Omni Score Summary */}
          {portfolioOmniStats && (
            <div className="rounded-3xl bg-[var(--oc-surface)] border border-[var(--oc-border)] p-5 flex flex-wrap items-center justify-between gap-5">
              <div className="flex items-center gap-4">
                {(() => {
                  const c = getOmniScoreColor(portfolioOmniStats.roundedScore);
                  return (
                    <div
                      style={{
                        borderColor: `${c}55`,
                        backgroundColor: `${c}16`,
                        color: c,
                      }}
                      className="w-13 h-13 px-3 py-2 rounded-2xl border-2 flex flex-col items-center justify-center shrink-0"
                    >
                      <span className="font-mono text-xl font-bold leading-none">
                        {portfolioOmniStats.avgScore.toFixed(1)}
                      </span>
                      <span className="text-[9px] font-mono opacity-80 mt-0.5">
                        / 10
                      </span>
                    </div>
                  );
                })()}
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold">
                      {isNl ? "Portfolio Omni Score" : "Portfolio Omni Score"}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-[#089981]/12 text-[#089981] text-[10px] font-mono font-semibold">
                      {portfolioOmniStats.buyCount} {isNl ? "Koop" : "Buy"}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-[#f59e0b]/12 text-[#f59e0b] text-[10px] font-mono font-semibold">
                      {portfolioOmniStats.holdCount} {isNl ? "Houden" : "Hold"}
                    </span>
                    {portfolioOmniStats.sellCount > 0 && (
                      <span className="px-2 py-0.5 rounded-full bg-[#f23645]/12 text-[#f23645] text-[10px] font-mono font-semibold">
                        {portfolioOmniStats.sellCount} {isNl ? "Verkoop" : "Sell"}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[var(--oc-muted)] mt-0.5">
                    {isNl
                      ? "Waardegewogen multi-factor score over alle actieve posities (vs. S&P 500 / STOXX 600)."
                      : "Value-weighted multi-factor score across all active holdings (vs. S&P 500 / STOXX 600)."}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 flex-1 min-w-[260px] max-w-[460px]">
                {[
                  {
                    label: isNl ? "Technisch" : "Technical",
                    val: portfolioOmniStats.technical,
                  },
                  {
                    label: isNl ? "Fundament." : "Fundament.",
                    val: portfolioOmniStats.fundamental,
                  },
                  { label: "Sentiment", val: portfolioOmniStats.sentiment },
                  {
                    label: isNl ? "Stabiliteit" : "Stability",
                    val: portfolioOmniStats.risk,
                  },
                ].map((sub) => {
                  const c = getOmniScoreColor(Math.round(sub.val));
                  return (
                    <div
                      key={sub.label}
                      className="px-3 py-2 rounded-2xl bg-[var(--oc-bg)]/60 border border-[var(--oc-border)]"
                    >
                      <div className="text-[10px] text-[var(--oc-muted)] truncate">
                        {sub.label}
                      </div>
                      <div
                        style={{ color: c }}
                        className="font-mono text-xs font-bold mt-0.5"
                      >
                        {sub.val.toFixed(1)}/10
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Portfolio Value History Chart */}
          {activeHoldings.length > 0 && historySeries.length > 1 && (
            <div className="rounded-3xl bg-[var(--oc-surface)] border border-[var(--oc-border)] p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3 flex-wrap">
                  <div className="flex items-center gap-2 text-sm font-semibold">
                    <TrendingUp className="w-4 h-4 text-[var(--oc-accent)]" />
                    <span>
                      {isNl
                        ? "Portefeuille-ontwikkeling"
                        : "Portfolio Performance"}
                    </span>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-mono font-semibold ${
                      totals.periodPnl >= 0
                        ? "bg-[#089981]/15 text-[#089981]"
                        : "bg-[#f23645]/15 text-[#f23645]"
                    }`}
                  >
                    {totals.periodPnl >= 0 ? "+" : "-"}
                    {curSymbol}
                    {Math.abs(totals.periodPnl).toLocaleString("nl-NL", {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}{" "}
                    ({totals.periodPct >= 0 ? "+" : ""}
                    {totals.periodPct.toFixed(2)}%)
                  </span>
                </div>

                <div className="flex gap-1 p-1 rounded-full bg-[var(--oc-elevated)] border border-[var(--oc-border)]">
                  {(["1W", "1M", "YTD", "1Y", "ALL"] as const).map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setPerfPeriod(p)}
                      className={`px-3 py-1 rounded-full text-xs font-mono transition ${
                        perfPeriod === p
                          ? "bg-[var(--oc-accent)] text-[var(--oc-accent-fg)] font-semibold"
                          : "text-[var(--oc-muted)] hover:text-[var(--oc-text)]"
                      }`}
                    >
                      {p === "1Y"
                        ? isNl
                          ? "1J"
                          : "1Y"
                        : p === "ALL"
                        ? isNl
                          ? "Alles"
                          : "All"
                        : p}
                    </button>
                  ))}
                </div>
              </div>
              <div
                ref={chartContainerRef}
                className="w-full h-[240px] rounded-2xl overflow-hidden"
              />
            </div>
          )}

          {/* Allocation Card (Bar / Pie Switcher for Companies + Sectors) */}
          {enriched.length > 0 && totals.totalVal > 0 && (
            <div className="rounded-3xl bg-[var(--oc-surface)] border border-[var(--oc-border)] p-5 space-y-5">
              {/* Header with Animated Sliding Bar / Pie Toggle */}
              <div className="flex items-center justify-between">
                <div className="text-xs font-semibold uppercase tracking-wider text-[var(--oc-muted)]">
                  {t.allocation}
                </div>
                <div className="relative grid grid-cols-2 p-1 rounded-full bg-[var(--oc-elevated)] border border-[var(--oc-border)]">
                  <div
                    className={`absolute top-1 bottom-1 left-1 w-[calc(50%-4px)] rounded-full bg-[var(--oc-accent)] shadow-sm transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                      allocView === "pie" ? "translate-x-full" : "translate-x-0"
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => switchAllocView("bar")}
                    className={`relative z-10 flex items-center justify-center gap-1.5 px-3.5 py-1 rounded-full text-xs transition-colors duration-200 ${
                      allocView === "bar"
                        ? "text-[var(--oc-accent-fg)] font-medium"
                        : "text-[var(--oc-muted)] hover:text-[var(--oc-text)]"
                    }`}
                  >
                    <BarChart3 className="w-3.5 h-3.5" />
                    <span>{t.viewBar}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => switchAllocView("pie")}
                    className={`relative z-10 flex items-center justify-center gap-1.5 px-3.5 py-1 rounded-full text-xs transition-colors duration-200 ${
                      allocView === "pie"
                        ? "text-[var(--oc-accent-fg)] font-medium"
                        : "text-[var(--oc-muted)] hover:text-[var(--oc-text)]"
                    }`}
                  >
                    <PieChart className="w-3.5 h-3.5" />
                    <span>{t.viewPie}</span>
                  </button>
                </div>
              </div>

              <div className="relative overflow-hidden">
                <div
                  className={`transition-all duration-350 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                    allocView === "bar"
                      ? "opacity-100 translate-y-0 scale-100 relative pointer-events-auto"
                      : "opacity-0 -translate-y-2 scale-[0.985] absolute inset-0 pointer-events-none"
                  }`}
                >
                  {/* Companies / Positions Bar */}
                  <div className="space-y-2.5">
                    <div className="w-full h-3 rounded-full overflow-hidden flex gap-0.5 bg-[var(--oc-elevated)]">
                      {enriched.map((item, idx) => {
                        const pct = (item.value / totals.totalVal) * 100;
                        return (
                          <div
                            key={item.id}
                            style={{
                              width: `${pct}%`,
                              backgroundColor: ALLOC_COLORS[idx % ALLOC_COLORS.length],
                            }}
                            title={`${item.symbol}: ${pct.toFixed(1)}%`}
                            className="h-full transition-all duration-300"
                          />
                        );
                      })}
                    </div>
                    <div className="flex flex-wrap gap-3 text-xs">
                      {enriched.map((item, idx) => {
                        const pct = (item.value / totals.totalVal) * 100;
                        return (
                          <div key={item.id} className="flex items-center gap-1.5">
                            <span
                              className="w-2.5 h-2.5 rounded-full"
                              style={{
                                backgroundColor: ALLOC_COLORS[idx % ALLOC_COLORS.length],
                              }}
                            />
                            <span className="font-mono font-medium">{item.symbol}</span>
                            <span className="text-[var(--oc-muted)]">
                              {pct.toFixed(1)}%
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Sectors Bar */}
                  <div
                    className="pt-4 border-t border-[var(--oc-border)] space-y-2.5"
                    onMouseLeave={() => setHoveredSector(null)}
                  >
                    <div className="flex items-center justify-between text-xs text-[var(--oc-muted)]">
                      <span className="font-medium">{t.allocationSectors}</span>
                      <span className="text-[11px] opacity-75">
                        {isNl
                          ? "Beweeg over een sector voor uitleg & posities"
                          : "Hover a sector for details & holdings"}
                      </span>
                    </div>
                    <div className="w-full h-3 rounded-full overflow-hidden flex gap-0.5 bg-[var(--oc-elevated)]">
                      {sectorBreakdown.map((sec, idx) => {
                        const pct = (sec.value / totals.totalVal) * 100;
                        const color = ALLOC_COLORS[(idx + 2) % ALLOC_COLORS.length];
                        const isHov = hoveredSector === sec.sector;
                        return (
                          <div
                            key={sec.sector}
                            onMouseEnter={() => setHoveredSector(sec.sector)}
                            style={{
                              width: `${pct}%`,
                              backgroundColor: color,
                              opacity:
                                hoveredSector && !isHov ? 0.35 : 1,
                            }}
                            className="h-full transition-all duration-200 cursor-pointer"
                          />
                        );
                      })}
                    </div>
                    <div className="flex flex-wrap gap-2 text-xs">
                      {sectorBreakdown.map((sec, idx) => {
                        const pct = (sec.value / totals.totalVal) * 100;
                        const color = ALLOC_COLORS[(idx + 2) % ALLOC_COLORS.length];
                        const label = translateSector(sec.sector, language);
                        const isHov = hoveredSector === sec.sector;
                        return (
                          <div
                            key={sec.sector}
                            onMouseEnter={() => setHoveredSector(sec.sector)}
                            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full border transition cursor-pointer ${
                              isHov
                                ? "bg-[var(--oc-elevated)] border-[var(--oc-accent)]/50"
                                : "bg-transparent border-transparent hover:bg-[var(--oc-bg)]"
                            }`}
                          >
                            <span
                              className="w-2.5 h-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: color }}
                            />
                            <span className="font-medium">{label}</span>
                            <span className="text-[var(--oc-muted)] font-mono">
                              {pct.toFixed(1)}%
                            </span>
                          </div>
                        );
                      })}
                    </div>

                    {hoveredSector && (() => {
                      const secObj = sectorBreakdown.find(
                        (s) => s.sector === hoveredSector
                      );
                      if (!secObj) return null;
                      const idx = sectorBreakdown.findIndex(
                        (s) => s.sector === hoveredSector
                      );
                      const color = ALLOC_COLORS[(idx + 2) % ALLOC_COLORS.length];
                      const pct = (secObj.value / totals.totalVal) * 100;
                      const label = translateSector(secObj.sector, language);
                      const itemsInSec = enriched.filter(
                        (it) =>
                          (it.sector === "—" ? "..." : it.sector) ===
                          secObj.sector
                      );
                      return (
                        <div className="mt-2 p-4 rounded-2xl bg-[var(--oc-elevated)] border border-[var(--oc-border)] space-y-2 transition-all">
                          <div className="flex items-center justify-between gap-3 flex-wrap">
                            <div className="flex items-center gap-2">
                              <span
                                className="w-3 h-3 rounded-full shrink-0"
                                style={{ backgroundColor: color }}
                              />
                              <span className="text-sm font-semibold">
                                {label}
                              </span>
                              <span className="px-2 py-0.5 rounded-full bg-[var(--oc-surface)] border border-[var(--oc-border)] text-[11px] font-mono">
                                {pct.toFixed(1)}%
                              </span>
                            </div>
                            <span className="text-xs font-mono font-semibold">
                              {secObj.value.toLocaleString("nl-NL", {
                                minimumFractionDigits: 2,
                                maximumFractionDigits: 2,
                              })}
                            </span>
                          </div>
                          <p className="text-xs text-[var(--oc-muted)] leading-relaxed">
                            {getSectorExplanation(secObj.sector, isNl)}
                          </p>
                          {itemsInSec.length > 0 && (
                            <div className="flex items-center gap-2 flex-wrap pt-1 text-[11px]">
                              <span className="text-[var(--oc-muted)]">
                                {isNl ? "Jouw posities:" : "Your holdings:"}
                              </span>
                              {itemsInSec.map((it) => (
                                <span
                                  key={it.id}
                                  className="px-2 py-0.5 rounded-full bg-[var(--oc-surface)] border border-[var(--oc-border)] font-mono"
                                >
                                  {it.symbol} (
                                  {((it.value / totals.totalVal) * 100).toFixed(1)}
                                  %)
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })()}
                  </div>
                </div>

                <div
                  className={`transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                    allocView === "pie"
                      ? "opacity-100 translate-y-0 scale-100 relative pointer-events-auto"
                      : "opacity-0 translate-y-2 scale-[0.96] absolute inset-0 pointer-events-none"
                  }`}
                >
                  <div className="grid lg:grid-cols-2 gap-6 pt-1">
                    <div
                      className={`space-y-3 transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                        allocView === "pie" ? "rotate-0 scale-100" : "-rotate-6 scale-95"
                      }`}
                    >
                      <div className="text-xs font-medium text-[var(--oc-muted)]">
                        {t.allocation}
                      </div>
                      <DonutChart
                        total={totals.totalVal}
                        centerLabel={t.allocation}
                        slices={enriched.map((item, idx) => ({
                          label: item.symbol,
                          value: item.value,
                          color: ALLOC_COLORS[idx % ALLOC_COLORS.length],
                        }))}
                      />
                    </div>

                    <div
                      className={`space-y-3 lg:border-l lg:border-[var(--oc-border)] lg:pl-6 transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                        allocView === "pie" ? "rotate-0 scale-100" : "rotate-6 scale-95"
                      }`}
                    >
                      <div className="text-xs font-medium text-[var(--oc-muted)]">
                        {t.allocationSectors}
                      </div>
                      <DonutChart
                        total={totals.totalVal}
                        centerLabel={t.allocationSectors}
                        slices={sectorBreakdown.map((sec, idx) => ({
                          label: translateSector(sec.sector, language),
                          value: sec.value,
                          color: ALLOC_COLORS[(idx + 2) % ALLOC_COLORS.length],
                        }))}
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Passive Dividend Tracker Card */}
          {enriched.length > 0 && (
            <div className="rounded-3xl bg-[var(--oc-surface)] border border-[var(--oc-border)] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Coins className="w-4 h-4 text-[#f59e0b]" />
                  <span className="text-xs font-semibold uppercase tracking-wider text-[var(--oc-muted)]">
                    {isNl ? "Passief Dividendoverzicht" : "Passive Dividend Tracker"}
                  </span>
                </div>
                <span className="text-xs font-mono px-2.5 py-1 rounded-full bg-[var(--oc-elevated)] border border-[var(--oc-border)] text-[var(--oc-text)]">
                  {isNl ? "Portfolio Yield" : "Portfolio Yield"}:{" "}
                  <strong className="text-[#f59e0b]">
                    {dividendStats.weightedYield.toFixed(2)}%
                  </strong>
                </span>
              </div>

              <div className="grid sm:grid-cols-3 gap-3">
                <div className="rounded-2xl bg-[var(--oc-elevated)] border border-[var(--oc-border)] px-4 py-3">
                  <div className="text-[11px] text-[var(--oc-muted)]">
                    {isNl ? "Jaarlijks Dividend" : "Annual Dividend"}
                  </div>
                  <div className="text-xl font-mono font-semibold mt-0.5 text-[#089981]">
                    {curSymbol}{" "}
                    {dividendStats.totalAnnual.toLocaleString("nl-NL", {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}
                  </div>
                </div>
                <div className="rounded-2xl bg-[var(--oc-elevated)] border border-[var(--oc-border)] px-4 py-3">
                  <div className="text-[11px] text-[var(--oc-muted)]">
                    {isNl ? "Maandelijks Gemiddelde" : "Monthly Average"}
                  </div>
                  <div className="text-xl font-mono font-semibold mt-0.5">
                    {curSymbol}{" "}
                    {dividendStats.monthlyAvg.toLocaleString("nl-NL", {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}
                  </div>
                </div>
                <div className="rounded-2xl bg-[var(--oc-elevated)] border border-[var(--oc-border)] px-4 py-3">
                  <div className="text-[11px] text-[var(--oc-muted)]">
                    {isNl ? "Uitkerende Posities" : "Paying Holdings"}
                  </div>
                  <div className="text-xl font-mono font-semibold mt-0.5">
                    {dividendStats.items.length} / {enriched.length}
                  </div>
                </div>
              </div>

              {dividendStats.items.length > 0 ? (
                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {dividendStats.items.map((d) => (
                    <div
                      key={d.symbol}
                      className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-2xl bg-[var(--oc-elevated)] border border-[var(--oc-border)]"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-xs font-semibold">
                            {d.symbol}
                          </span>
                          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded-full bg-[#f59e0b]/15 text-[#f59e0b]">
                            {d.yieldPct.toFixed(2)}%
                          </span>
                        </div>
                        <div className="text-[11px] text-[var(--oc-muted)] truncate">
                          {d.exDate
                            ? `Ex-div: ${d.exDate}`
                            : d.name}
                        </div>
                      </div>
                      <div className="text-right shrink-0 font-mono text-xs font-semibold text-[#089981]">
                        +{curSymbol}{" "}
                        {d.annualPayout.toLocaleString("nl-NL", {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}
                        <div className="text-[10px] font-normal text-[var(--oc-muted)]">
                          /{isNl ? "jr" : "yr"}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-xs text-[var(--oc-muted)]">
                  {isNl
                    ? "Geen van je huidige posities keert momenteel dividend uit (of dividenddata wordt geladen)."
                    : "None of your current holdings currently pay a dividend (or data is loading)."}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
      </div>
    </div>
  );
};
