import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Award,
  Plus,
  Search,
  Sparkles,
  TrendingDown,
  TrendingUp,
  X,
} from "lucide-react";
import {
  ColorType,
  IChartApi,
  UTCTimestamp,
  createChart,
} from "lightweight-charts";
import { useTerminalStore } from "../store/useTerminalStore";
import { getTheme } from "../utils/themes";
import {
  CompanyFinancials,
  CompanyInsights,
  fetchCandles,
  fetchCompanyFinancials,
  fetchCompanyInsights,
  fetchWatchlistQuotes,
  searchSymbols,
  SymbolSearchResult,
} from "../services/marketData";

type QuoteItem = Awaited<ReturnType<typeof fetchWatchlistQuotes>>[number];

const SERIES_COLORS = ["#2962ff", "#089981", "#a855f7", "#f59e0b"];

type ComparePeriod = "1M" | "1Y" | "5Y";

interface CompareAsset {
  symbol: string;
  name: string;
}

const COMPARE_PRESETS: Array<{
  id: string;
  labelNl: string;
  labelEn: string;
  items: CompareAsset[];
}> = [
  {
    id: "chips",
    labelNl: "AI & Chips",
    labelEn: "AI & Chips",
    items: [
      { symbol: "NVDA", name: "NVIDIA Corp." },
      { symbol: "ASML", name: "ASML Holding" },
      { symbol: "AMD", name: "AMD" },
    ],
  },
  {
    id: "indices",
    labelNl: "BEL 20 vs AEX vs S&P 500",
    labelEn: "BEL 20 vs AEX vs S&P 500",
    items: [
      { symbol: "^BFX", name: "BEL 20" },
      { symbol: "^AEX", name: "AEX Index" },
      { symbol: "^GSPC", name: "S&P 500" },
    ],
  },
  {
    id: "bigtech",
    labelNl: "Big Tech",
    labelEn: "Big Tech",
    items: [
      { symbol: "AAPL", name: "Apple" },
      { symbol: "MSFT", name: "Microsoft" },
      { symbol: "GOOGL", name: "Alphabet" },
      { symbol: "AMZN", name: "Amazon" },
    ],
  },
  {
    id: "crypto",
    labelNl: "Crypto Majors",
    labelEn: "Crypto Majors",
    items: [
      { symbol: "BTCUSDT", name: "Bitcoin" },
      { symbol: "ETHUSDT", name: "Ethereum" },
      { symbol: "SOLUSDT", name: "Solana" },
    ],
  },
];

function formatCompactCap(val: number | null | undefined, cur: string): string {
  if (val === null || val === undefined || !isFinite(val) || val <= 0) return "—";
  const prefix = cur === "EUR" ? "€" : "$";
  if (val >= 1e12) return `${prefix}${(val / 1e12).toFixed(2)}T`;
  if (val >= 1e9) return `${prefix}${(val / 1e9).toFixed(1)}B`;
  if (val >= 1e6) return `${prefix}${(val / 1e6).toFixed(0)}M`;
  return `${prefix}${val.toLocaleString("nl-NL")}`;
}

function isEquityLike(sym: string): boolean {
  const u = sym.toUpperCase();
  return (
    !u.endsWith("USDT") &&
    !u.endsWith("USDC") &&
    !u.endsWith("BUSD") &&
    !u.endsWith("=X") &&
    !u.endsWith("=F") &&
    !u.startsWith("^")
  );
}

export const ComparePage: React.FC = () => {
  const { language, theme, closeCompare, setActiveSymbol, setActiveView } =
    useTerminalStore();
  const isNl = language === "nl";
  const activeTheme = getTheme(theme);

  const [assets, setAssets] = useState<CompareAsset[]>(() => {
    try {
      const raw = localStorage.getItem("omnichart_compare_assets");
      if (raw) {
        const parsed = JSON.parse(raw) as CompareAsset[];
        if (Array.isArray(parsed) && parsed.length >= 1) {
          return parsed.slice(0, 4);
        }
      }
    } catch {
      // ignore
    }
    return COMPARE_PRESETS[0].items;
  });

  const updateAssets = (next: CompareAsset[]) => {
    const trimmed = next.slice(0, 4);
    setAssets(trimmed);
    localStorage.setItem("omnichart_compare_assets", JSON.stringify(trimmed));
  };

  const [period, setPeriod] = useState<ComparePeriod>("1Y");
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<SymbolSearchResult[]>([]);

  const [quotesMap, setQuotesMap] = useState<Record<string, QuoteItem>>({});
  const [insightsMap, setInsightsMap] = useState<
    Record<string, CompanyInsights | null>
  >({});
  const [financialsMap, setFinancialsMap] = useState<
    Record<string, CompanyFinancials | null>
  >({});
  const [candlesBySym, setCandlesBySym] = useState<
    Record<string, Array<{ time: number; close: number }>>
  >({});
  const [loadingChart, setLoadingChart] = useState(false);

  const chartContainerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<IChartApi | null>(null);

  // Autocomplete search
  useEffect(() => {
    const q = searchQuery.trim();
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
  }, [searchQuery]);

  // Fetch live quotes
  useEffect(() => {
    if (assets.length === 0) return;
    let active = true;
    const syms = assets.map((a) => a.symbol);
    const refresh = async () => {
      const list = await fetchWatchlistQuotes(syms).catch(() => []);
      if (!active || list.length === 0) return;
      setQuotesMap((prev) => {
        const next = { ...prev };
        for (const q of list) {
          next[q.symbol.toUpperCase()] = q;
        }
        return next;
      });
    };
    refresh();
    const timer = window.setInterval(refresh, 15000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [assets]);

  // Fetch insights + financials for equity tickers
  useEffect(() => {
    const missing = assets
      .map((a) => a.symbol.toUpperCase())
      .filter((u) => isEquityLike(u) && !(u in insightsMap));
    if (missing.length === 0) return;
    let active = true;
    Promise.all(
      missing.map(async (sym) => {
        const [ins, fin] = await Promise.all([
          fetchCompanyInsights(sym).catch(() => null),
          fetchCompanyFinancials(sym).catch(() => null),
        ]);
        return { sym, ins, fin };
      })
    ).then((rows) => {
      if (!active) return;
      setInsightsMap((prev) => {
        const next = { ...prev };
        for (const r of rows) next[r.sym] = r.ins;
        return next;
      });
      setFinancialsMap((prev) => {
        const next = { ...prev };
        for (const r of rows) next[r.sym] = r.fin;
        return next;
      });
    });
    return () => {
      active = false;
    };
  }, [assets, insightsMap]);

  // Fetch candles according to period ("1d" for 1M/1Y, "1w" for 5Y)
  useEffect(() => {
    if (assets.length === 0) {
      setCandlesBySym({});
      return;
    }
    let active = true;
    setLoadingChart(true);
    const tf = period === "5Y" ? "1w" : "1d";
    Promise.all(
      assets.map((a) =>
        fetchCandles(a.symbol, tf)
          .then((c) => ({ sym: a.symbol.toUpperCase(), candles: c }))
          .catch(() => ({ sym: a.symbol.toUpperCase(), candles: [] }))
      )
    )
      .then((res) => {
        if (!active) return;
        const next: Record<string, Array<{ time: number; close: number }>> = {};
        for (const r of res) {
          next[r.sym] = r.candles.map((c) => ({ time: c.time, close: c.close }));
        }
        setCandlesBySym(next);
      })
      .finally(() => {
        if (active) setLoadingChart(false);
      });
    return () => {
      active = false;
    };
  }, [assets, period]);

  // Normalize each asset's candles to percentage return from start of selected period
  const normalizedSeries = useMemo(() => {
    const nowSec = Math.floor(Date.now() / 1000);
    const days = period === "1M" ? 30 : period === "1Y" ? 365 : 5 * 365;
    const cutoff = nowSec - days * 86400;

    return assets.map((asset, idx) => {
      const sym = asset.symbol.toUpperCase();
      const raw = candlesBySym[sym] ?? [];
      const filtered = raw.filter((c) => c.time >= cutoff && c.close > 0);
      const pts = filtered.length >= 2 ? filtered : raw.slice(-30);
      if (pts.length === 0) {
        return {
          symbol: sym,
          name: asset.name,
          color: SERIES_COLORS[idx % SERIES_COLORS.length],
          points: [] as Array<{ time: number; value: number }>,
          periodReturn: null as number | null,
        };
      }
      const base = pts[0].close;
      const points = pts.map((p) => ({
        time: p.time,
        value: Number((((p.close - base) / base) * 100).toFixed(2)),
      }));
      const periodReturn = points[points.length - 1]?.value ?? null;
      return {
        symbol: sym,
        name: asset.name,
        color: SERIES_COLORS[idx % SERIES_COLORS.length],
        points,
        periodReturn,
      };
    });
  }, [assets, candlesBySym, period]);

  // Render Lightweight Charts multi-line normalized chart
  useEffect(() => {
    const el = chartContainerRef.current;
    if (!el) return;
    const hasData = normalizedSeries.some((s) => s.points.length >= 2);
    if (!hasData) return;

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
      rightPriceScale: {
        borderColor: activeTheme.border,
      },
      localization: {
        priceFormatter: (p: number) => `${p >= 0 ? "+" : ""}${p.toFixed(1)}%`,
      },
      timeScale: {
        borderColor: activeTheme.border,
        timeVisible: false,
        fixLeftEdge: true,
        fixRightEdge: true,
      },
      autoSize: true,
    });
    chartRef.current = chart;

    let zeroLineAdded = false;
    for (const s of normalizedSeries) {
      if (s.points.length < 2) continue;
      const line = chart.addLineSeries({
        color: s.color,
        lineWidth: 2,
        priceLineVisible: false,
        lastValueVisible: true,
        title: s.symbol,
      });
      line.setData(
        s.points.map((pt) => ({
          time: pt.time as UTCTimestamp,
          value: pt.value,
        }))
      );
      if (!zeroLineAdded) {
        line.createPriceLine({
          price: 0,
          color: activeTheme.border,
          lineWidth: 1,
          lineStyle: 2,
          axisLabelVisible: false,
        });
        zeroLineAdded = true;
      }
    }
    chart.timeScale().fitContent();

    return () => {
      chart.remove();
      chartRef.current = null;
    };
  }, [normalizedSeries, activeTheme]);

  const addAsset = (symbol: string, name?: string) => {
    const clean = symbol.trim().toUpperCase();
    if (!clean) return;
    if (assets.some((a) => a.symbol.toUpperCase() === clean)) {
      setSearchQuery("");
      setSearchResults([]);
      return;
    }
    if (assets.length >= 4) return;
    updateAssets([...assets, { symbol: clean, name: name?.trim() || clean }]);
    setSearchQuery("");
    setSearchResults([]);
  };

  const removeAsset = (symbol: string) => {
    if (assets.length <= 1) return;
    updateAssets(assets.filter((a) => a.symbol.toUpperCase() !== symbol.toUpperCase()));
  };

  // Compute comparison row metrics per asset
  const rowsData = useMemo(() => {
    return assets.map((asset, idx) => {
      const sym = asset.symbol.toUpperCase();
      const quote = quotesMap[sym];
      const ins = insightsMap[sym];
      const fin = financialsMap[sym];
      const norm = normalizedSeries[idx];

      const price = quote?.price ?? null;
      const changePct = quote?.changePercent ?? null;
      const currency = ins?.currency || quote?.currency || "USD";

      const latestMarginRaw =
        fin?.financials_yearly?.[0]?.profit_margin ??
        fin?.financials_quarterly?.[0]?.profit_margin ??
        null;

      const targetMean = ins?.target_mean ?? null;
      const upsidePct =
        targetMean !== null && price !== null && price > 0
          ? ((targetMean - price) / price) * 100
          : null;

      return {
        symbol: sym,
        name: asset.name,
        color: SERIES_COLORS[idx % SERIES_COLORS.length],
        price,
        changePct,
        currency,
        periodReturn: norm?.periodReturn ?? null,
        marketCap: ins?.market_cap ?? null,
        trailingPe: ins?.trailing_pe ?? null,
        forwardPe: ins?.forward_pe ?? null,
        profitMargin: latestMarginRaw,
        dividendYield: ins?.dividend_yield ?? null,
        upsidePct,
        targetMean,
        analystCount: ins?.analyst_count ?? null,
        recommendation: ins?.recommendation_key || "",
      };
    });
  }, [assets, quotesMap, insightsMap, financialsMap, normalizedSeries]);

  const bestIndex = (
    vals: Array<number | null>,
    mode: "max" | "minPositive"
  ): number => {
    let bestIdx = -1;
    let bestVal = mode === "max" ? -Infinity : Infinity;
    vals.forEach((v, idx) => {
      if (v === null || !isFinite(v)) return;
      if (mode === "max" && v > bestVal) {
        bestVal = v;
        bestIdx = idx;
      } else if (mode === "minPositive" && v > 0 && v < bestVal) {
        bestVal = v;
        bestIdx = idx;
      }
    });
    return bestIdx;
  };

  const bestReturnIdx = bestIndex(
    rowsData.map((r) => r.periodReturn),
    "max"
  );
  const bestCapIdx = bestIndex(
    rowsData.map((r) => r.marketCap),
    "max"
  );
  const bestPeIdx = bestIndex(
    rowsData.map((r) => r.trailingPe),
    "minPositive"
  );
  const bestFwdPeIdx = bestIndex(
    rowsData.map((r) => r.forwardPe),
    "minPositive"
  );
  const bestMarginIdx = bestIndex(
    rowsData.map((r) => r.profitMargin),
    "max"
  );
  const bestDivIdx = bestIndex(
    rowsData.map((r) => r.dividendYield),
    "max"
  );
  const bestUpsideIdx = bestIndex(
    rowsData.map((r) => r.upsidePct),
    "max"
  );

  return (
    <div className="fixed inset-0 z-40 h-screen w-screen bg-[var(--oc-bg)] text-[var(--oc-text)] flex flex-col overflow-hidden portfolio-screen-in">
      {/* Header */}
      <header className="h-20 px-10 border-b border-[var(--oc-border)] bg-[var(--oc-surface)] flex items-center justify-between shrink-0 gap-4">
        <div className="flex items-center gap-4">
          <button
            onClick={closeCompare}
            className="flex items-center gap-2 px-4 py-2 rounded-full bg-[var(--oc-elevated)] hover:opacity-90 border border-[var(--oc-border)] text-sm font-medium text-[var(--oc-text)] transition active:scale-[0.97]"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{isNl ? "Terug" : "Back"}</span>
          </button>
          <div className="flex items-center gap-2.5">
            <ArrowLeftRight className="w-5 h-5 text-[var(--oc-accent)]" />
            <h1 className="text-lg font-semibold tracking-tight">
              {isNl ? "Side-by-Side Vergelijken" : "Side-by-Side Compare"}
            </h1>
          </div>
        </div>

        {/* Presets */}
        <div className="hidden lg:flex items-center gap-1.5">
          {COMPARE_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => updateAssets(preset.items)}
              className="px-3 py-1.5 rounded-full bg-[var(--oc-elevated)] hover:border-[var(--oc-accent)] border border-[var(--oc-border)] text-xs font-medium transition"
            >
              {isNl ? preset.labelNl : preset.labelEn}
            </button>
          ))}
        </div>
      </header>

      {/* Main Content */}
      <div className="flex-1 overflow-y-auto px-10 py-7">
        <div className="max-w-[1440px] w-full mx-auto space-y-6">
          {/* Asset Selection Bar */}
          <div className="rounded-3xl bg-[var(--oc-surface)] border border-[var(--oc-border)] p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {assets.map((asset, idx) => {
                const color = SERIES_COLORS[idx % SERIES_COLORS.length];
                return (
                  <div
                    key={asset.symbol}
                    className="flex items-center gap-2 pl-3 pr-2 py-1.5 rounded-full bg-[var(--oc-elevated)] border border-[var(--oc-border)] text-xs"
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: color }}
                    />
                    <span className="font-mono font-semibold">{asset.symbol}</span>
                    <span className="text-[var(--oc-muted)] hidden sm:inline max-w-[140px] truncate">
                      {asset.name}
                    </span>
                    {assets.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeAsset(asset.symbol)}
                        className="p-0.5 rounded-full hover:bg-[var(--oc-bg)] text-[var(--oc-muted)] hover:text-[#f23645] transition"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                );
              })}

              {assets.length < 4 && (
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-[var(--oc-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        if (searchResults.length > 0) {
                          addAsset(searchResults[0].symbol, searchResults[0].name);
                        } else if (searchQuery.trim()) {
                          addAsset(searchQuery);
                        }
                      }
                    }}
                    placeholder={
                      isNl
                        ? "Voeg aandeel/index toe (max 4)..."
                        : "Add stock/index (max 4)..."
                    }
                    className="w-56 sm:w-64 bg-[var(--oc-elevated)] border border-[var(--oc-border)] focus:border-[var(--oc-accent)] rounded-full pl-8 pr-3 py-1.5 text-xs font-mono outline-none"
                  />

                  {searchResults.length > 0 && (
                    <div className="absolute left-0 right-0 top-10 bg-[var(--oc-surface)] border border-[var(--oc-border)] rounded-2xl shadow-2xl z-50 max-h-60 overflow-y-auto p-1.5">
                      {searchResults.map((r) => (
                        <button
                          key={`${r.symbol}-${r.exchange}`}
                          type="button"
                          onClick={() => addAsset(r.symbol, r.name)}
                          className="w-full flex items-center justify-between px-3 py-2 rounded-xl hover:bg-[var(--oc-elevated)] text-left text-xs"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <Plus className="w-3.5 h-3.5 text-[var(--oc-accent)] shrink-0" />
                            <span className="font-mono font-semibold">{r.symbol}</span>
                            <span className="text-[var(--oc-muted)] truncate">
                              {r.name}
                            </span>
                          </div>
                          <span className="text-[10px] text-[var(--oc-muted)] ml-2 shrink-0">
                            {r.exchange || r.quote_type}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="text-[11px] text-[var(--oc-muted)]">
              {assets.length}/4 {isNl ? "geselecteerd" : "selected"}
            </div>
          </div>

          {/* Normalized %-Performance Chart Card */}
          <div className="rounded-3xl bg-[var(--oc-surface)] border border-[var(--oc-border)] p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-3">
                <span className="text-xs font-semibold uppercase tracking-wider text-[var(--oc-muted)]">
                  {isNl
                    ? "Genormaliseerde Koersontwikkeling (%)"
                    : "Normalized Performance (%)"}
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  {normalizedSeries.map((s) => (
                    <span
                      key={s.symbol}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[var(--oc-elevated)] border border-[var(--oc-border)] text-xs font-mono"
                    >
                      <span
                        className="w-2 h-2 rounded-full"
                        style={{ backgroundColor: s.color }}
                      />
                      <span className="font-semibold">{s.symbol}</span>
                      {s.periodReturn !== null && (
                        <span
                          className={
                            s.periodReturn >= 0
                              ? "text-[#089981] font-semibold"
                              : "text-[#f23645] font-semibold"
                          }
                        >
                          {s.periodReturn >= 0 ? "+" : ""}
                          {s.periodReturn.toFixed(1)}%
                        </span>
                      )}
                    </span>
                  ))}
                </div>
              </div>

              <div className="flex items-center gap-1 p-1 rounded-full bg-[var(--oc-elevated)] border border-[var(--oc-border)] text-xs font-mono">
                {(["1M", "1Y", "5Y"] as const).map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setPeriod(p)}
                    className={`px-3 py-1 rounded-full transition ${
                      period === p
                        ? "bg-[var(--oc-accent)] text-[var(--oc-accent-fg)] font-semibold"
                        : "text-[var(--oc-muted)] hover:text-[var(--oc-text)]"
                    }`}
                  >
                    {p === "1Y" ? (isNl ? "1J" : "1Y") : p === "5Y" ? (isNl ? "5J" : "5Y") : "1M"}
                  </button>
                ))}
              </div>
            </div>

            <div className="relative w-full h-[300px] rounded-2xl overflow-hidden">
              <div ref={chartContainerRef} className="w-full h-full" />
              {loadingChart && (
                <div className="absolute top-3 right-3 px-3 py-1 rounded-full bg-[var(--oc-elevated)]/90 border border-[var(--oc-border)] text-[11px] text-[var(--oc-muted)] flex items-center gap-1.5">
                  <Sparkles className="w-3 h-3 animate-pulse text-[var(--oc-accent)]" />
                  <span>{isNl ? "Data laden..." : "Loading..."}</span>
                </div>
              )}
            </div>
          </div>

          {/* Direct Side-by-Side Comparison Table */}
          <div className="rounded-3xl bg-[var(--oc-surface)] border border-[var(--oc-border)] overflow-hidden">
            <div className="px-6 py-4 border-b border-[var(--oc-border)] flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-[var(--oc-muted)]">
                {isNl
                  ? "Fundamentele & Waarderingsvergelijking"
                  : "Fundamentals & Valuation Comparison"}
              </span>
              <span className="text-[11px] text-[var(--oc-muted)] flex items-center gap-1">
                <Award className="w-3.5 h-3.5 text-[#089981]" />
                <span>
                  {isNl ? "Beste score per rij gemarkeerd" : "Best per row highlighted"}
                </span>
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-[var(--oc-border)] bg-[var(--oc-elevated)]/40">
                    <th className="text-left px-6 py-3.5 text-xs font-semibold text-[var(--oc-muted)] w-52">
                      {isNl ? "Statistiek" : "Metric"}
                    </th>
                    {rowsData.map((col) => (
                      <th key={col.symbol} className="text-left px-5 py-3.5 min-w-[180px]">
                        <button
                          type="button"
                          onClick={() => {
                            setActiveSymbol(col.symbol, col.name);
                            setActiveView("terminal");
                          }}
                          className="group text-left"
                        >
                          <div className="flex items-center gap-2">
                            <span
                              className="w-2.5 h-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: col.color }}
                            />
                            <span className="font-mono font-semibold text-sm group-hover:text-[var(--oc-accent)] transition">
                              {col.symbol}
                            </span>
                            <ArrowUpRight className="w-3.5 h-3.5 opacity-0 group-hover:opacity-100 text-[var(--oc-accent)] transition" />
                          </div>
                          <div className="text-[11px] font-normal text-[var(--oc-muted)] truncate max-w-[180px] pl-4">
                            {col.name}
                          </div>
                        </button>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--oc-border)] font-mono text-xs sm:text-sm">
                  {/* Live Price */}
                  <tr className="hover:bg-[var(--oc-elevated)]/30">
                    <td className="px-6 py-3.5 font-sans text-xs font-medium text-[var(--oc-muted)]">
                      {isNl ? "Live Koers" : "Live Price"}
                    </td>
                    {rowsData.map((col) => {
                      const up = (col.changePct ?? 0) >= 0;
                      return (
                        <td key={col.symbol} className="px-5 py-3.5">
                          {col.price !== null ? (
                            <div className="flex items-center gap-2">
                              <span className="font-semibold">
                                {col.price.toFixed(2)} {col.currency}
                              </span>
                              {col.changePct !== null && (
                                <span
                                  className={`text-xs inline-flex items-center gap-0.5 ${
                                    up ? "text-[#089981]" : "text-[#f23645]"
                                  }`}
                                >
                                  {up ? (
                                    <TrendingUp className="w-3 h-3" />
                                  ) : (
                                    <TrendingDown className="w-3 h-3" />
                                  )}
                                  {up ? "+" : ""}
                                  {col.changePct.toFixed(2)}%
                                </span>
                              )}
                            </div>
                          ) : (
                            <span className="text-[var(--oc-muted)]">—</span>
                          )}
                        </td>
                      );
                    })}
                  </tr>

                  {/* Period Return */}
                  <tr className="hover:bg-[var(--oc-elevated)]/30">
                    <td className="px-6 py-3.5 font-sans text-xs font-medium text-[var(--oc-muted)]">
                      {isNl ? "Rendement" : "Return"} (
                      {period === "1Y" ? (isNl ? "1J" : "1Y") : period === "5Y" ? (isNl ? "5J" : "5Y") : "1M"}
                      )
                    </td>
                    {rowsData.map((col, idx) => (
                      <td key={col.symbol} className="px-5 py-3.5">
                        {col.periodReturn !== null ? (
                          <span
                            className={`inline-flex items-center gap-1.5 font-semibold px-2.5 py-0.5 rounded-full ${
                              idx === bestReturnIdx
                                ? "bg-[#089981]/15 text-[#089981]"
                                : col.periodReturn >= 0
                                ? "text-[#089981]"
                                : "text-[#f23645]"
                            }`}
                          >
                            {col.periodReturn >= 0 ? "+" : ""}
                            {col.periodReturn.toFixed(2)}%
                            {idx === bestReturnIdx && <Award className="w-3 h-3" />}
                          </span>
                        ) : (
                          <span className="text-[var(--oc-muted)]">—</span>
                        )}
                      </td>
                    ))}
                  </tr>

                  {/* Market Cap */}
                  <tr className="hover:bg-[var(--oc-elevated)]/30">
                    <td className="px-6 py-3.5 font-sans text-xs font-medium text-[var(--oc-muted)]">
                      Market Cap
                    </td>
                    {rowsData.map((col, idx) => (
                      <td key={col.symbol} className="px-5 py-3.5">
                        <span
                          className={
                            idx === bestCapIdx && col.marketCap
                              ? "font-semibold text-[#089981]"
                              : ""
                          }
                        >
                          {formatCompactCap(col.marketCap, col.currency)}
                        </span>
                      </td>
                    ))}
                  </tr>

                  {/* Trailing P/E */}
                  <tr className="hover:bg-[var(--oc-elevated)]/30">
                    <td className="px-6 py-3.5 font-sans text-xs font-medium text-[var(--oc-muted)]">
                      Trailing P/E
                    </td>
                    {rowsData.map((col, idx) => (
                      <td key={col.symbol} className="px-5 py-3.5">
                        {col.trailingPe !== null ? (
                          <span
                            className={
                              idx === bestPeIdx
                                ? "font-semibold text-[#089981]"
                                : ""
                            }
                          >
                            {col.trailingPe.toFixed(1)}x
                          </span>
                        ) : (
                          <span className="text-[var(--oc-muted)]">—</span>
                        )}
                      </td>
                    ))}
                  </tr>

                  {/* Forward P/E */}
                  <tr className="hover:bg-[var(--oc-elevated)]/30">
                    <td className="px-6 py-3.5 font-sans text-xs font-medium text-[var(--oc-muted)]">
                      Forward P/E
                    </td>
                    {rowsData.map((col, idx) => (
                      <td key={col.symbol} className="px-5 py-3.5">
                        {col.forwardPe !== null ? (
                          <span
                            className={
                              idx === bestFwdPeIdx
                                ? "font-semibold text-[#089981]"
                                : ""
                            }
                          >
                            {col.forwardPe.toFixed(1)}x
                          </span>
                        ) : (
                          <span className="text-[var(--oc-muted)]">—</span>
                        )}
                      </td>
                    ))}
                  </tr>

                  {/* Profit Margin */}
                  <tr className="hover:bg-[var(--oc-elevated)]/30">
                    <td className="px-6 py-3.5 font-sans text-xs font-medium text-[var(--oc-muted)]">
                      {isNl ? "Winstmarge" : "Profit Margin"}
                    </td>
                    {rowsData.map((col, idx) => (
                      <td key={col.symbol} className="px-5 py-3.5">
                        {col.profitMargin !== null ? (
                          <span
                            className={
                              idx === bestMarginIdx
                                ? "font-semibold text-[#089981]"
                                : ""
                            }
                          >
                            {col.profitMargin.toFixed(1)}%
                          </span>
                        ) : (
                          <span className="text-[var(--oc-muted)]">—</span>
                        )}
                      </td>
                    ))}
                  </tr>

                  {/* Dividend Yield */}
                  <tr className="hover:bg-[var(--oc-elevated)]/30">
                    <td className="px-6 py-3.5 font-sans text-xs font-medium text-[var(--oc-muted)]">
                      {isNl ? "Dividendrendement" : "Dividend Yield"}
                    </td>
                    {rowsData.map((col, idx) => (
                      <td key={col.symbol} className="px-5 py-3.5">
                        {col.dividendYield !== null && col.dividendYield > 0 ? (
                          <span
                            className={
                              idx === bestDivIdx
                                ? "font-semibold text-[#f59e0b]"
                                : ""
                            }
                          >
                            {col.dividendYield.toFixed(2)}%
                          </span>
                        ) : (
                          <span className="text-[var(--oc-muted)]">—</span>
                        )}
                      </td>
                    ))}
                  </tr>

                  {/* Analyst Upside */}
                  <tr className="hover:bg-[var(--oc-elevated)]/30">
                    <td className="px-6 py-3.5 font-sans text-xs font-medium text-[var(--oc-muted)]">
                      {isNl ? "Analisten-upside" : "Analyst Upside"}
                    </td>
                    {rowsData.map((col, idx) => (
                      <td key={col.symbol} className="px-5 py-3.5">
                        {col.upsidePct !== null ? (
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`font-semibold ${
                                idx === bestUpsideIdx
                                  ? "text-[#089981]"
                                  : col.upsidePct >= 0
                                  ? "text-[#089981]"
                                  : "text-[#f23645]"
                              }`}
                            >
                              {col.upsidePct >= 0 ? "+" : ""}
                              {col.upsidePct.toFixed(1)}%
                            </span>
                            {col.recommendation && (
                              <span className="text-[10px] uppercase px-2 py-0.5 rounded-full bg-[var(--oc-elevated)] border border-[var(--oc-border)] text-[var(--oc-muted)]">
                                {col.recommendation.replace("_", " ")}
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="text-[var(--oc-muted)]">—</span>
                        )}
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
