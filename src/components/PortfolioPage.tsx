import React, { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowUpRight,
  BarChart3,
  Briefcase,
  PieChart,
  Plus,
  Search,
  Trash2,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import { useTerminalStore } from "../store/useTerminalStore";
import { translateSector, TRANSLATIONS } from "../utils/i18n";
import {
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
              className="flex items-center justify-between px-3 py-2 rounded-2xl bg-[var(--oc-bg)] border border-[var(--oc-border)] text-xs"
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
    portfolio,
    closePortfolio,
    addPortfolioHolding,
    removePortfolioHolding,
    setActiveSymbol,
    setActiveView,
  } = useTerminalStore();

  const t = TRANSLATIONS[language];
  const [closing, setClosing] = useState(false);

  const [symbolQuery, setSymbolQuery] = useState("");
  const [selectedName, setSelectedName] = useState("");
  const [searchResults, setSearchResults] = useState<SymbolSearchResult[]>([]);
  const [quantityInput, setQuantityInput] = useState("");
  const [avgPriceInput, setAvgPriceInput] = useState("");
  const [addingBusy, setAddingBusy] = useState(false);

  const [livePrices, setLivePrices] = useState<Record<string, number>>({});
  const [sectorsMap, setSectorsMap] = useState<Record<string, string>>({});
  const [allocView, setAllocView] = useState<"bar" | "pie">(() => {
    const saved = localStorage.getItem("omnichart_alloc_view");
    return saved === "pie" ? "pie" : "bar";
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

  // Fetch live prices for all portfolio holdings
  useEffect(() => {
    if (portfolio.length === 0) return;
    let active = true;
    const syms = Array.from(new Set(portfolio.map((p) => p.symbol)));
    const refresh = async () => {
      const quotes = await fetchWatchlistQuotes(syms).catch(() => []);
      if (!active || quotes.length === 0) return;
      const map: Record<string, number> = {};
      for (const q of quotes) {
        map[q.symbol.toUpperCase()] = q.price;
      }
      setLivePrices((prev) => ({ ...prev, ...map }));
    };
    refresh();
    const timer = window.setInterval(refresh, 12000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [portfolio]);

  // Fetch sectors for all portfolio holdings
  useEffect(() => {
    if (portfolio.length === 0) return;
    let active = true;
    const syms = Array.from(new Set(portfolio.map((p) => p.symbol)));
    fetchSymbolSectors(syms).then((map) => {
      if (active && Object.keys(map).length > 0) {
        setSectorsMap((prev) => ({ ...prev, ...map }));
      }
    });
    return () => {
      active = false;
    };
  }, [portfolio]);

  const enriched = useMemo(() => {
    return portfolio.map((h) => {
      const curPrice = livePrices[h.symbol.toUpperCase()] ?? h.avgPrice;
      const invested = h.quantity * h.avgPrice;
      const value = h.quantity * curPrice;
      const pnl = value - invested;
      const pnlPct = invested > 0 ? (pnl / invested) * 100 : 0;
      const sector = sectorsMap[h.symbol.toUpperCase()] ?? "—";
      return { ...h, curPrice, invested, value, pnl, pnlPct, sector };
    });
  }, [portfolio, livePrices, sectorsMap]);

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
    return { totalVal, totalInv, totalPnl, totalPnlPct };
  }, [enriched]);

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

        <span className="text-sm text-[var(--oc-muted)] hidden sm:inline">
          {t.portfolioSubtitle}
        </span>
      </header>

      {/* Scrollable Fullscreen Content */}
      <div className="flex-1 overflow-y-auto px-10 py-8">
        <div className="max-w-[1440px] w-full mx-auto space-y-6">
          {/* Summary KPI Cards */}
          <div className="grid sm:grid-cols-3 gap-4">
            <div className="rounded-3xl bg-[var(--oc-surface)] border border-[var(--oc-border)] p-5">
              <div className="text-xs text-[var(--oc-muted)]">{t.totalValue}</div>
              <div className="text-3xl font-mono font-semibold mt-1.5">
                {totals.totalVal.toLocaleString("nl-NL", {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                })}
              </div>
            </div>

            <div className="rounded-3xl bg-[var(--oc-surface)] border border-[var(--oc-border)] p-5">
              <div className="text-xs text-[var(--oc-muted)]">
                {t.totalInvested}
              </div>
              <div className="text-3xl font-mono font-semibold mt-1.5">
                {totals.totalInv.toLocaleString("nl-NL", {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                })}
              </div>
            </div>

            <div className="rounded-3xl bg-[var(--oc-surface)] border border-[var(--oc-border)] p-5">
              <div className="text-xs text-[var(--oc-muted)]">{t.totalPnL}</div>
              <div
                className={`text-3xl font-mono font-semibold mt-1.5 flex items-center gap-2 ${
                  totals.totalPnl >= 0 ? "text-[#089981]" : "text-[#f23645]"
                }`}
              >
                <span>
                  {totals.totalPnl >= 0 ? "+" : ""}
                  {totals.totalPnl.toLocaleString("nl-NL", {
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

          {/* Allocation Card (Bar / Pie Switcher for Companies + Sectors) */}
          {enriched.length > 0 && totals.totalVal > 0 && (
            <div className="rounded-3xl bg-[var(--oc-surface)] border border-[var(--oc-border)] p-5 space-y-5">
              {/* Header with Bar / Pie Toggle */}
              <div className="flex items-center justify-between">
                <div className="text-xs font-semibold uppercase tracking-wider text-[var(--oc-muted)]">
                  {t.allocation}
                </div>
                <div className="flex gap-1 p-1 rounded-full bg-[var(--oc-bg)] border border-[var(--oc-border)]">
                  <button
                    type="button"
                    onClick={() => switchAllocView("bar")}
                    className={`flex items-center gap-1.5 px-3 py-1 rounded-full text-xs transition ${
                      allocView === "bar"
                        ? "bg-[var(--oc-accent)] text-[var(--oc-accent-fg)] font-medium"
                        : "text-[var(--oc-muted)] hover:text-[var(--oc-text)]"
                    }`}
                  >
                    <BarChart3 className="w-3.5 h-3.5" />
                    <span>{t.viewBar}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => switchAllocView("pie")}
                    className={`flex items-center gap-1.5 px-3 py-1 rounded-full text-xs transition ${
                      allocView === "pie"
                        ? "bg-[var(--oc-accent)] text-[var(--oc-accent-fg)] font-medium"
                        : "text-[var(--oc-muted)] hover:text-[var(--oc-text)]"
                    }`}
                  >
                    <PieChart className="w-3.5 h-3.5" />
                    <span>{t.viewPie}</span>
                  </button>
                </div>
              </div>

              {allocView === "bar" ? (
                <>
                  {/* Companies / Positions Bar */}
                  <div className="space-y-2.5">
                    <div className="w-full h-3 rounded-full overflow-hidden flex gap-0.5 bg-[var(--oc-bg)]">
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
                  <div className="pt-4 border-t border-[var(--oc-border)] space-y-2.5">
                    <div className="text-xs font-medium text-[var(--oc-muted)]">
                      {t.allocationSectors}
                    </div>
                    <div className="w-full h-3 rounded-full overflow-hidden flex gap-0.5 bg-[var(--oc-bg)]">
                      {sectorBreakdown.map((sec, idx) => {
                        const pct = (sec.value / totals.totalVal) * 100;
                        const color = ALLOC_COLORS[(idx + 2) % ALLOC_COLORS.length];
                        const label = translateSector(sec.sector, language);
                        return (
                          <div
                            key={sec.sector}
                            style={{
                              width: `${pct}%`,
                              backgroundColor: color,
                            }}
                            title={`${label}: ${pct.toFixed(1)}%`}
                            className="h-full transition-all duration-300"
                          />
                        );
                      })}
                    </div>
                    <div className="flex flex-wrap gap-3 text-xs">
                      {sectorBreakdown.map((sec, idx) => {
                        const pct = (sec.value / totals.totalVal) * 100;
                        const color = ALLOC_COLORS[(idx + 2) % ALLOC_COLORS.length];
                        const label = translateSector(sec.sector, language);
                        return (
                          <div key={sec.sector} className="flex items-center gap-1.5">
                            <span
                              className="w-2.5 h-2.5 rounded-full"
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
                  </div>
                </>
              ) : (
                <div className="grid lg:grid-cols-2 gap-6 pt-1">
                  <div className="space-y-3">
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

                  <div className="space-y-3 lg:border-l lg:border-[var(--oc-border)] lg:pl-6">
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
              )}
            </div>
          )}

          {/* Add Position Form */}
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
                  className="w-full bg-[var(--oc-bg)] border border-[var(--oc-border)] focus:border-[var(--oc-accent)] rounded-2xl pl-10 pr-4 py-2.5 text-sm font-mono outline-none"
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
                  className="w-full bg-[var(--oc-bg)] border border-[var(--oc-border)] focus:border-[var(--oc-accent)] rounded-2xl px-4 py-2.5 text-sm font-mono outline-none"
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
                  className="w-full bg-[var(--oc-bg)] border border-[var(--oc-border)] focus:border-[var(--oc-accent)] rounded-2xl px-4 py-2.5 text-sm font-mono outline-none"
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

                      <button
                        onClick={() => removePortfolioHolding(item.id)}
                        className="p-2 rounded-full text-[var(--oc-muted)] hover:text-[#f23645] hover:bg-[#f23645]/10 transition"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
