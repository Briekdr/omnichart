import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowUpRight,
  BarChart3,
  Briefcase,
  Coins,
  History,
  PieChart,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  TrendingDown,
  TrendingUp,
  Wallet,
} from "lucide-react";
import {
  ColorType,
  IChartApi,
  UTCTimestamp,
  createChart,
} from "lightweight-charts";
import { useTerminalStore } from "../store/useTerminalStore";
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
    closePortfolio,
    addPortfolioHolding,
    removePortfolioHolding,
    executePaperTrade,
    resetPaperAccount,
    setActiveSymbol,
    setActiveView,
  } = useTerminalStore();

  const [accountMode, setAccountMode] = useState<"real" | "paper">(() => {
    const saved = localStorage.getItem("omnichart_portfolio_mode");
    return saved === "paper" ? "paper" : "real";
  });
  const switchAccountMode = (mode: "real" | "paper") => {
    setAccountMode(mode);
    localStorage.setItem("omnichart_portfolio_mode", mode);
    setPaperError(null);
  };
  const activeHoldings = accountMode === "paper" ? paperHoldings : portfolio;

  const [paperSide, setPaperSide] = useState<"BUY" | "SELL">("BUY");
  const [paperError, setPaperError] = useState<string | null>(null);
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
    const src = (fromCur || "USD").toUpperCase();
    if (src === displayCurrency) return amount;
    if (src === "EUR" && displayCurrency === "USD") return amount * eurUsdRate;
    if (src === "USD" && displayCurrency === "EUR") return amount / eurUsdRate;
    return amount;
  };
  const [sectorsMap, setSectorsMap] = useState<Record<string, string>>({});
  const [candlesBySym, setCandlesBySym] = useState<
    Record<string, Array<{ time: number; close: number }>>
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
      new Set([...activeHoldings.map((p) => p.symbol), "EURUSD=X"])
    );
    const refresh = async () => {
      const quotes = await fetchWatchlistQuotes(syms).catch(() => []);
      if (!active || quotes.length === 0) return;
      const map: Record<string, number> = {};
      const chgMap: Record<string, number> = {};
      const curMap: Record<string, string> = {};
      for (const q of quotes) {
        const u = q.symbol.toUpperCase();
        if (u === "EURUSD=X" && q.price > 0) {
          setEurUsdRate(q.price);
          continue;
        }
        map[u] = q.price;
        chgMap[u] = q.changePercent;
        if (q.currency) curMap[u] = q.currency.toUpperCase();
      }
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
    Promise.all(
      syms.map((sym) =>
        fetchCandles(sym, "1d")
          .then((c) => ({ sym, candles: c }))
          .catch(() => ({ sym, candles: [] }))
      )
    ).then((results) => {
      if (!active) return;
      const map: Record<string, Array<{ time: number; close: number }>> = {};
      for (const r of results) {
        map[r.sym] = r.candles.map((c) => ({ time: c.time, close: c.close }));
      }
      setCandlesBySym(map);
    });
    return () => {
      active = false;
    };
  }, [activeHoldings]);

  // Build currency-converted historical portfolio value curve
  const historySeries = useMemo(() => {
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
  }, [activeHoldings, candlesBySym, liveCurrencies, displayCurrency, eurUsdRate]);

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
        timeVisible: false,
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
      const assetCur =
        liveCurrencies[u] ||
        (u.endsWith(".BR") ||
        u.endsWith(".AS") ||
        u.endsWith(".PA") ||
        u.endsWith(".DE") ||
        u.endsWith(".MI") ||
        u.endsWith(".MC")
          ? "EUR"
          : "USD");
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

  const paperCashDisplay = convertAmount(paperCashEur, "EUR");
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

      {/* Scrollable Fullscreen Content */}
      <div className="flex-1 overflow-y-auto px-10 py-8">
        <div className="max-w-[1440px] w-full mx-auto space-y-6">
          {/* Summary KPI Cards */}
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-3xl bg-[var(--oc-surface)] border border-[var(--oc-border)] p-5">
              <div className="text-xs text-[var(--oc-muted)]">
                {accountMode === "paper"
                  ? isNl
                    ? "Totale Oefenwaarde"
                    : "Paper Account Value"
                  : t.totalValue}
              </div>
              <div className="text-3xl font-mono font-semibold mt-1.5">
                {curSymbol}{" "}
                {(accountMode === "paper"
                  ? paperTotalAccountVal
                  : totals.totalVal
                ).toLocaleString("nl-NL", {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                })}
              </div>
              {accountMode === "paper" && (
                <div className="text-[11px] font-mono text-[var(--oc-muted)] mt-1">
                  {isNl ? "Posities" : "Holdings"}: {curSymbol}{" "}
                  {totals.totalVal.toLocaleString("nl-NL", {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })}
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
                <span>
                  {totals.todayPnl >= 0 ? "+" : "-"}
                  {curSymbol}
                  {Math.abs(totals.todayPnl).toLocaleString("nl-NL", {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })}
                </span>
                <span className="text-sm px-2.5 py-0.5 rounded-full bg-current/10">
                  {totals.todayPct >= 0 ? "+" : ""}
                  {totals.todayPct.toFixed(2)}%
                </span>
              </div>
            </div>

            {accountMode === "paper" ? (
              <div className="rounded-3xl bg-[var(--oc-surface)] border border-[var(--oc-border)] p-5">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs text-[var(--oc-muted)]">
                    {isNl ? "Beschikbaar Cash" : "Available Cash"}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      resetPaperAccount();
                      setPaperError(null);
                    }}
                    title={isNl ? "Reset naar €10.000" : "Reset to €10,000"}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[var(--oc-elevated)] hover:opacity-80 border border-[var(--oc-border)] text-[10px] font-medium text-[var(--oc-muted)] hover:text-[var(--oc-text)] transition"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Reset €10k</span>
                  </button>
                </div>
                <div className="text-3xl font-mono font-semibold mt-1.5 text-[#089981]">
                  {curSymbol}{" "}
                  {paperCashDisplay.toLocaleString("nl-NL", {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })}
                </div>
              </div>
            ) : (
              <div className="rounded-3xl bg-[var(--oc-surface)] border border-[var(--oc-border)] p-5">
                <div className="text-xs text-[var(--oc-muted)]">
                  {t.totalInvested}
                </div>
                <div className="text-3xl font-mono font-semibold mt-1.5">
                  {curSymbol}{" "}
                  {totals.totalInv.toLocaleString("nl-NL", {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })}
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
                <span>
                  {totals.totalPnl >= 0 ? "+" : "-"}
                  {curSymbol}
                  {Math.abs(totals.totalPnl).toLocaleString("nl-NL", {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })}
                </span>
                <span className="text-sm px-2.5 py-0.5 rounded-full bg-current/10">
                  {totals.totalPnlPct >= 0 ? "+" : ""}
                  {totals.totalPnlPct.toFixed(2)}%
                </span>
              </div>
            </div>
          </div>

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

          {/* Add Position Form (Real) OR Paper Trading Order Ticket */}
          {accountMode === "real" ? (
            <form
              onSubmit={handleAdd}
              className="rounded-3xl bg-[var(--oc-surface)] border border-[var(--oc-border)] p-5 space-y-3"
            >
              <div className="text-xs font-semibold text-[var(--oc-muted)] uppercase tracking-wider">
                {t.addPosition}
              </div>
              <div className="grid sm:grid-cols-12 gap-3 items-center">
                <div className="sm:col-span-5 relative">
                  <Search className="w-4 h-4 text-[var(--oc-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={symbolQuery}
                    onChange={(e) => {
                      setSymbolQuery(e.target.value);
                      setSelectedName("");
                    }}
                    placeholder={t.tickerPlaceholder}
                    className="w-full bg-[var(--oc-elevated)] border border-[var(--oc-border)] focus:border-[var(--oc-accent)] rounded-2xl pl-10 pr-4 py-2.5 text-sm font-mono outline-none"
                  />

                  {searchResults.length > 0 && (
                    <div className="absolute left-0 right-0 top-12 bg-[var(--oc-surface)] border border-[var(--oc-border)] rounded-2xl shadow-2xl z-50 max-h-56 overflow-y-auto p-1.5">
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

                <div className="sm:col-span-2">
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={quantityInput}
                    onChange={(e) => setQuantityInput(e.target.value)}
                    placeholder={t.quantity}
                    className="w-full bg-[var(--oc-elevated)] border border-[var(--oc-border)] focus:border-[var(--oc-accent)] rounded-2xl px-4 py-2.5 text-sm font-mono outline-none"
                  />
                </div>

                <div className="sm:col-span-3">
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={avgPriceInput}
                    onChange={(e) => setAvgPriceInput(e.target.value)}
                    placeholder={t.avgBuyPriceOptional}
                    className="w-full bg-[var(--oc-elevated)] border border-[var(--oc-border)] focus:border-[var(--oc-accent)] rounded-2xl px-4 py-2.5 text-sm font-mono outline-none"
                  />
                </div>

                <div className="sm:col-span-2">
                  <button
                    type="submit"
                    disabled={addingBusy}
                    className="w-full flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-2xl bg-[var(--oc-accent)] text-[var(--oc-accent-fg)] hover:opacity-90 disabled:opacity-50 text-sm font-semibold transition"
                  >
                    <Plus className="w-4 h-4" />
                    <span>{addingBusy ? "..." : t.open}</span>
                  </button>
                </div>
              </div>
            </form>
          ) : (
            <form
              onSubmit={handlePaperOrder}
              className="rounded-3xl bg-[var(--oc-surface)] border border-[var(--oc-border)] p-5 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="text-xs font-semibold text-[var(--oc-muted)] uppercase tracking-wider">
                    {isNl ? "Paper Order Uitvoeren" : "Place Paper Order"}
                  </span>
                  <div className="flex items-center gap-1 p-0.5 rounded-full bg-[var(--oc-elevated)] border border-[var(--oc-border)] text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        setPaperSide("BUY");
                        setPaperError(null);
                      }}
                      className={`px-3 py-1 rounded-full font-semibold transition ${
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
                      className={`px-3 py-1 rounded-full font-semibold transition ${
                        paperSide === "SELL"
                          ? "bg-[#f23645] text-white"
                          : "text-[var(--oc-muted)] hover:text-[var(--oc-text)]"
                      }`}
                    >
                      {isNl ? "Verkoop" : "Sell"}
                    </button>
                  </div>
                </div>

                {resolvedTicketSym && livePrices[resolvedTicketSym] > 0 && (
                  <div className="text-xs font-mono px-3 py-1 rounded-full bg-[var(--oc-elevated)] border border-[var(--oc-border)]">
                    Live {resolvedTicketSym}:{" "}
                    <strong>
                      {livePrices[resolvedTicketSym].toFixed(2)}{" "}
                      {inferAssetCur(resolvedTicketSym)}
                    </strong>
                  </div>
                )}
              </div>

              <div className="grid sm:grid-cols-12 gap-3 items-center">
                <div className="sm:col-span-5 relative">
                  <Search className="w-4 h-4 text-[var(--oc-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={symbolQuery}
                    onChange={(e) => {
                      setSymbolQuery(e.target.value);
                      setSelectedName("");
                      setPaperError(null);
                    }}
                    placeholder={t.tickerPlaceholder}
                    className="w-full bg-[var(--oc-elevated)] border border-[var(--oc-border)] focus:border-[var(--oc-accent)] rounded-2xl pl-10 pr-4 py-2.5 text-sm font-mono outline-none"
                  />

                  {searchResults.length > 0 && (
                    <div className="absolute left-0 right-0 top-12 bg-[var(--oc-surface)] border border-[var(--oc-border)] rounded-2xl shadow-2xl z-50 max-h-56 overflow-y-auto p-1.5">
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

                <div className="sm:col-span-2">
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
                    className="w-full bg-[var(--oc-elevated)] border border-[var(--oc-border)] focus:border-[var(--oc-accent)] rounded-2xl px-4 py-2.5 text-sm font-mono outline-none"
                  />
                </div>

                <div className="sm:col-span-3 flex items-center gap-1.5">
                  {[0.25, 0.5, 1].map((pct) => (
                    <button
                      key={pct}
                      type="button"
                      onClick={() => handleQuickPaperSize(pct)}
                      className="flex-1 py-2.5 rounded-2xl bg-[var(--oc-elevated)] hover:opacity-80 border border-[var(--oc-border)] text-xs font-mono font-medium transition"
                    >
                      {pct * 100}%
                    </button>
                  ))}
                </div>

                <div className="sm:col-span-2">
                  <button
                    type="submit"
                    disabled={addingBusy}
                    className={`w-full flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-2xl text-white hover:opacity-90 disabled:opacity-50 text-sm font-semibold transition ${
                      paperSide === "BUY" ? "bg-[#089981]" : "bg-[#f23645]"
                    }`}
                  >
                    <span>
                      {addingBusy
                        ? "..."
                        : paperSide === "BUY"
                        ? isNl
                          ? "Koop"
                          : "Buy"
                        : isNl
                        ? "Verkoop"
                        : "Sell"}
                    </span>
                  </button>
                </div>
              </div>

              {paperError && (
                <div className="text-xs text-[#f23645] bg-[#f23645]/10 border border-[#f23645]/25 rounded-xl px-3.5 py-2">
                  {paperError}
                </div>
              )}
            </form>
          )}

          {/* Holdings List */}
          <div className="rounded-3xl bg-[var(--oc-surface)] border border-[var(--oc-border)] overflow-hidden">
            {enriched.length === 0 ? (
              <div className="p-10 text-center text-sm text-[var(--oc-muted)]">
                {t.noPositions}
              </div>
            ) : (
              <div className="divide-y divide-[var(--oc-border)]">
                {enriched.map((item) => {
                  const isUp = item.pnl >= 0;
                  return (
                    <div
                      key={item.id}
                      className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-4 px-6 py-4 hover:bg-[var(--oc-elevated)]/60 transition"
                    >
                      <button
                        onClick={() => {
                          setActiveSymbol(item.symbol, item.name);
                          setActiveView("terminal");
                        }}
                        className="flex items-center gap-3 text-left group min-w-[180px]"
                      >
                        <div>
                          <div className="font-mono font-semibold text-sm flex items-center gap-1.5">
                            {item.symbol}
                            <ArrowUpRight className="w-3.5 h-3.5 opacity-0 group-hover:opacity-100 text-[var(--oc-accent)] transition" />
                          </div>
                          <div className="text-xs text-[var(--oc-muted)]">
                            {item.name}
                          </div>
                        </div>
                      </button>

                      <div className="flex items-center gap-6 sm:gap-10 font-mono text-xs sm:text-sm">
                        <div>
                          <div className="text-[11px] text-[var(--oc-muted)]">
                            {t.quantity}
                          </div>
                          <div>{item.quantity}</div>
                        </div>
                        <div>
                          <div className="text-[11px] text-[var(--oc-muted)]">
                            {t.avgBuyPrice}
                          </div>
                          <div>{item.avgPrice.toFixed(2)}</div>
                        </div>
                        <div>
                          <div className="text-[11px] text-[var(--oc-muted)]">
                            {t.currentPrice}
                          </div>
                          <div>{item.curPrice.toFixed(2)}</div>
                        </div>
                        <div className="text-right min-w-[90px]">
                          <div className="text-[11px] text-[var(--oc-muted)]">
                            {t.positionValue}
                          </div>
                          <div className="font-semibold">
                            {item.value.toFixed(2)}
                          </div>
                        </div>
                        <div className="text-right min-w-[100px]">
                          <div className="text-[11px] text-[var(--oc-muted)]">
                            P&L
                          </div>
                          <div
                            className={`flex items-center justify-end gap-1 font-semibold ${
                              isUp ? "text-[#089981]" : "text-[#f23645]"
                            }`}
                          >
                            {isUp ? (
                              <TrendingUp className="w-3.5 h-3.5" />
                            ) : (
                              <TrendingDown className="w-3.5 h-3.5" />
                            )}
                            <span>
                              {isUp ? "+" : ""}
                              {item.pnl.toFixed(2)} ({item.pnlPct.toFixed(1)}%)
                            </span>
                          </div>
                        </div>
                      </div>

                      {accountMode === "real" ? (
                        <button
                          onClick={() => removePortfolioHolding(item.id)}
                          className="p-2 rounded-full text-[var(--oc-muted)] hover:text-[#f23645] hover:bg-[#f23645]/10 transition"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setPaperSide("SELL");
                            setSymbolQuery(item.symbol);
                            setSelectedName(item.name);
                            setQuantityInput(String(item.quantity));
                            setPaperError(null);
                          }}
                          className="px-3 py-1.5 rounded-full bg-[#f23645]/10 text-[#f23645] hover:bg-[#f23645]/20 text-xs font-semibold transition"
                        >
                          {isNl ? "Verkoop" : "Sell"}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Paper Trading History */}
          {accountMode === "paper" && paperHistory.length > 0 && (
            <div className="rounded-3xl bg-[var(--oc-surface)] border border-[var(--oc-border)] p-5 space-y-3">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[var(--oc-muted)]">
                <History className="w-4 h-4" />
                <span>{isNl ? "Transactiehistorie" : "Order History"}</span>
              </div>
              <div className="divide-y divide-[var(--oc-border)]">
                {paperHistory.slice(0, 15).map((tr) => (
                  <div
                    key={tr.id}
                    className="flex flex-wrap items-center justify-between gap-3 py-2.5 text-xs font-mono"
                  >
                    <div className="flex items-center gap-2.5">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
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
                          ? "VERKOOP"
                          : "SELL"}
                      </span>
                      <span className="font-semibold">{tr.symbol}</span>
                      <span className="text-[var(--oc-muted)]">
                        {tr.quantity} × {tr.price.toFixed(2)} {tr.currency}
                      </span>
                    </div>
                    <div className="flex items-center gap-4">
                      <span className="font-semibold">
                        €{tr.totalEur.toFixed(2)}
                      </span>
                      <span className="text-[11px] text-[var(--oc-muted)]">
                        {new Date(tr.timestamp).toLocaleString("nl-NL", {
                          day: "2-digit",
                          month: "2-digit",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
