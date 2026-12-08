import React, { useEffect, useMemo, useState } from "react";
import {
  Activity,
  ArrowLeft,
  ArrowUpRight,
  Flame,
  LayoutGrid,
  Radar,
  RefreshCw,
  SlidersHorizontal,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import { useTerminalStore } from "../store/useTerminalStore";
import { translateSector } from "../utils/i18n";
import {
  fetchMarketMovers,
  fetchSectorHeatmap,
  HeatmapTile,
  MarketMoversResponse,
  runYahooScreener,
  ScreenerFilter,
  ScreenerItem,
} from "../services/marketData";

type RadarTab = "movers" | "heatmap" | "screener";

const YAHOO_SECTORS = [
  "ALL",
  "Technology",
  "Financial Services",
  "Healthcare",
  "Consumer Cyclical",
  "Industrials",
  "Communication Services",
  "Consumer Defensive",
  "Energy",
  "Basic Materials",
  "Real Estate",
  "Utilities",
];

function formatCompactNum(val: number | null | undefined, prefix = ""): string {
  if (val === null || val === undefined || !isFinite(val) || val <= 0) return "—";
  if (val >= 1e12) return `${prefix}${(val / 1e12).toFixed(2)}T`;
  if (val >= 1e9) return `${prefix}${(val / 1e9).toFixed(1)}B`;
  if (val >= 1e6) return `${prefix}${(val / 1e6).toFixed(1)}M`;
  if (val >= 1e3) return `${prefix}${(val / 1e3).toFixed(0)}K`;
  return `${prefix}${val.toFixed(0)}`;
}

function getHeatmapTileStyle(chg: number): {
  bg: string;
  border: string;
  text: string;
} {
  if (chg >= 3) {
    return {
      bg: "rgba(8, 153, 129, 0.42)",
      border: "rgba(8, 153, 129, 0.75)",
      text: "#ffffff",
    };
  }
  if (chg >= 1.2) {
    return {
      bg: "rgba(8, 153, 129, 0.26)",
      border: "rgba(8, 153, 129, 0.55)",
      text: "#e6fff9",
    };
  }
  if (chg > 0.15) {
    return {
      bg: "rgba(8, 153, 129, 0.14)",
      border: "rgba(8, 153, 129, 0.35)",
      text: "#089981",
    };
  }
  if (chg <= -3) {
    return {
      bg: "rgba(242, 54, 69, 0.42)",
      border: "rgba(242, 54, 69, 0.75)",
      text: "#ffffff",
    };
  }
  if (chg <= -1.2) {
    return {
      bg: "rgba(242, 54, 69, 0.26)",
      border: "rgba(242, 54, 69, 0.55)",
      text: "#ffe8ea",
    };
  }
  if (chg < -0.15) {
    return {
      bg: "rgba(242, 54, 69, 0.14)",
      border: "rgba(242, 54, 69, 0.35)",
      text: "#f23645",
    };
  }
  return {
    bg: "var(--oc-elevated)",
    border: "var(--oc-border)",
    text: "var(--oc-muted)",
  };
}

export const MarketRadarPage: React.FC = () => {
  const {
    language,
    closeRadar,
    setActiveSymbol,
    setActiveView,
    openCompanyDashboard,
  } = useTerminalStore();
  const isNl = language === "nl";

  const [tab, setTab] = useState<RadarTab>("movers");

  // Movers state
  const [moversRegion, setMoversRegion] = useState<"US" | "EU" | "CRYPTO">("US");
  const [movers, setMovers] = useState<MarketMoversResponse | null>(null);
  const [loadingMovers, setLoadingMovers] = useState(false);

  // Heatmap state
  const [heatmapRegion, setHeatmapRegion] = useState<"US" | "EU">("US");
  const [heatmapTiles, setHeatmapTiles] = useState<HeatmapTile[]>([]);
  const [loadingHeatmap, setLoadingHeatmap] = useState(false);

  // Screener state
  const [filter, setFilter] = useState<ScreenerFilter>({
    region: "US",
    sector: "ALL",
    min_market_cap: 10_000_000_000,
    max_pe: null,
    min_dividend: null,
    sort_by: "intradaymarketcap",
    sort_dir: "DESC",
  });
  const [screenerResults, setScreenerResults] = useState<ScreenerItem[]>([]);
  const [loadingScreener, setLoadingScreener] = useState(false);

  const loadMovers = async (reg: "US" | "EU" | "CRYPTO") => {
    setLoadingMovers(true);
    try {
      const res = await fetchMarketMovers(reg);
      setMovers(res);
    } finally {
      setLoadingMovers(false);
    }
  };

  const loadHeatmap = async (reg: "US" | "EU") => {
    setLoadingHeatmap(true);
    try {
      const res = await fetchSectorHeatmap(reg);
      setHeatmapTiles(res);
    } finally {
      setLoadingHeatmap(false);
    }
  };

  const loadScreener = async (f: ScreenerFilter) => {
    setLoadingScreener(true);
    try {
      const res = await runYahooScreener(f);
      setScreenerResults(res);
    } finally {
      setLoadingScreener(false);
    }
  };

  useEffect(() => {
    if (tab === "movers") loadMovers(moversRegion);
  }, [tab, moversRegion]);

  useEffect(() => {
    if (tab === "heatmap") loadHeatmap(heatmapRegion);
  }, [tab, heatmapRegion]);

  useEffect(() => {
    if (tab === "screener") loadScreener(filter);
  }, [tab, filter]);

  const heatmapBySector = useMemo(() => {
    const groups = new Map<string, HeatmapTile[]>();
    for (const tile of heatmapTiles) {
      const list = groups.get(tile.sector) ?? [];
      list.push(tile);
      groups.set(tile.sector, list);
    }
    return Array.from(groups.entries())
      .map(([sector, items]) => {
        const sorted = [...items].sort((a, b) => b.market_cap - a.market_cap);
        const totalCap = sorted.reduce((acc, t) => acc + t.market_cap, 0);
        const avgChg =
          sorted.reduce((acc, t) => acc + t.change_percent, 0) /
          Math.max(1, sorted.length);
        return { sector, items: sorted, totalCap, avgChg };
      })
      .sort((a, b) => b.totalCap - a.totalCap);
  }, [heatmapTiles]);

  const openInTerminal = (symbol: string, name?: string) => {
    setActiveSymbol(symbol, name);
    setActiveView("terminal");
  };

  const renderMoverList = (
    title: string,
    accentColor: string,
    icon: React.ReactNode,
    items: ScreenerItem[],
    showVolume = false
  ) => (
    <div className="rounded-3xl bg-[var(--oc-surface)] border border-[var(--oc-border)] overflow-hidden flex flex-col">
      <div className="px-5 py-4 border-b border-[var(--oc-border)] flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span style={{ color: accentColor }}>{icon}</span>
          <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--oc-text)]">
            {title}
          </h3>
        </div>
        <span className="text-[11px] font-mono text-[var(--oc-muted)]">
          Top {items.length}
        </span>
      </div>

      {loadingMovers && items.length === 0 ? (
        <div className="p-8 text-center text-xs text-[var(--oc-muted)]">
          {isNl ? "Live marktdata ophalen..." : "Fetching live market data..."}
        </div>
      ) : items.length === 0 ? (
        <div className="p-8 text-center text-xs text-[var(--oc-muted)]">
          {isNl ? "Geen resultaten beschikbaar." : "No data available."}
        </div>
      ) : (
        <div className="divide-y divide-[var(--oc-border)]">
          {items.map((item) => {
            const isUp = item.change_percent >= 0;
            return (
              <div
                key={item.symbol}
                onClick={() => openInTerminal(item.symbol, item.name)}
                className="px-5 py-3 flex items-center justify-between gap-3 hover:bg-[var(--oc-elevated)]/60 cursor-pointer transition group"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono text-xs font-semibold">
                      {item.symbol}
                    </span>
                    <ArrowUpRight className="w-3 h-3 opacity-0 group-hover:opacity-100 text-[var(--oc-accent)] transition" />
                  </div>
                  <div className="text-[11px] text-[var(--oc-muted)] truncate max-w-[175px]">
                    {item.name}
                  </div>
                </div>

                <div className="text-right font-mono shrink-0">
                  <div className="text-xs font-semibold">
                    {item.price >= 1
                      ? item.price.toFixed(2)
                      : item.price.toFixed(4)}{" "}
                    <span className="text-[10px] text-[var(--oc-muted)] font-normal">
                      {item.currency}
                    </span>
                  </div>
                  <div className="flex items-center justify-end gap-2">
                    {showVolume && (
                      <span className="text-[10px] text-[var(--oc-muted)]">
                        Vol {formatCompactNum(item.volume)}
                      </span>
                    )}
                    <span
                      className={`text-[11px] font-semibold ${
                        isUp ? "text-[#089981]" : "text-[#f23645]"
                      }`}
                    >
                      {isUp ? "+" : ""}
                      {item.change_percent.toFixed(2)}%
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );

  return (
    <div className="fixed inset-0 z-40 h-screen w-screen bg-[var(--oc-bg)] text-[var(--oc-text)] flex flex-col overflow-hidden portfolio-screen-in">
      {/* Header */}
      <header className="h-20 px-10 border-b border-[var(--oc-border)] bg-[var(--oc-surface)] flex items-center justify-between shrink-0 gap-4">
        <div className="flex items-center gap-4">
          <button
            onClick={closeRadar}
            className="flex items-center gap-2 px-4 py-2 rounded-full bg-[var(--oc-elevated)] hover:opacity-90 border border-[var(--oc-border)] text-sm font-medium text-[var(--oc-text)] transition active:scale-[0.97]"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{isNl ? "Terug" : "Back"}</span>
          </button>
          <div className="flex items-center gap-2.5">
            <Radar className="w-5 h-5 text-[var(--oc-accent)]" />
            <h1 className="text-lg font-semibold tracking-tight">
              {isNl ? "Marktradar & Screener" : "Market Radar & Screener"}
            </h1>
          </div>
        </div>

        {/* Mode Tabs */}
        <div className="flex items-center gap-1 p-1 rounded-full bg-[var(--oc-elevated)] border border-[var(--oc-border)] text-xs">
          <button
            type="button"
            onClick={() => setTab("movers")}
            className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-full font-medium transition ${
              tab === "movers"
                ? "bg-[var(--oc-accent)] text-[var(--oc-accent-fg)] font-semibold"
                : "text-[var(--oc-muted)] hover:text-[var(--oc-text)]"
            }`}
          >
            <Flame className="w-3.5 h-3.5" />
            <span>{isNl ? "Marktradar" : "Movers"}</span>
          </button>
          <button
            type="button"
            onClick={() => setTab("heatmap")}
            className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-full font-medium transition ${
              tab === "heatmap"
                ? "bg-[var(--oc-accent)] text-[var(--oc-accent-fg)] font-semibold"
                : "text-[var(--oc-muted)] hover:text-[var(--oc-text)]"
            }`}
          >
            <LayoutGrid className="w-3.5 h-3.5" />
            <span>{isNl ? "Sector-Heatmap" : "Sector Heatmap"}</span>
          </button>
          <button
            type="button"
            onClick={() => setTab("screener")}
            className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-full font-medium transition ${
              tab === "screener"
                ? "bg-[var(--oc-accent)] text-[var(--oc-accent-fg)] font-semibold"
                : "text-[var(--oc-muted)] hover:text-[var(--oc-text)]"
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>{isNl ? "Live Screener" : "Live Screener"}</span>
          </button>
        </div>
      </header>

      {/* Main Content */}
      <div className="flex-1 overflow-y-auto px-10 py-7">
        <div className="max-w-[1440px] w-full mx-auto space-y-6">
          {/* TAB 1: MARKET MOVERS */}
          {tab === "movers" && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-1.5 p-1 rounded-full bg-[var(--oc-surface)] border border-[var(--oc-border)] text-xs">
                  {(
                    [
                      { id: "US", label: "VS (US Equities)" },
                      { id: "EU", label: "Europa (EU)" },
                      { id: "CRYPTO", label: "Crypto (24u)" },
                    ] as const
                  ).map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => setMoversRegion(r.id)}
                      className={`px-3.5 py-1.5 rounded-full font-medium transition ${
                        moversRegion === r.id
                          ? "bg-[var(--oc-accent)] text-[var(--oc-accent-fg)] font-semibold"
                          : "text-[var(--oc-muted)] hover:text-[var(--oc-text)]"
                      }`}
                    >
                      {r.label}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => loadMovers(moversRegion)}
                  disabled={loadingMovers}
                  className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[var(--oc-surface)] hover:bg-[var(--oc-elevated)] border border-[var(--oc-border)] text-xs font-medium transition"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${loadingMovers ? "animate-spin" : ""}`}
                  />
                  <span>{isNl ? "Vernieuwen" : "Refresh"}</span>
                </button>
              </div>

              <div className="grid lg:grid-cols-3 gap-5">
                {renderMoverList(
                  isNl ? "Grootste Stijgers" : "Top Gainers",
                  "#089981",
                  <TrendingUp className="w-4 h-4" />,
                  movers?.gainers ?? []
                )}
                {renderMoverList(
                  isNl ? "Grootste Dalers" : "Top Losers",
                  "#f23645",
                  <TrendingDown className="w-4 h-4" />,
                  movers?.losers ?? []
                )}
                {renderMoverList(
                  isNl ? "Meest Verhandeld" : "Most Active",
                  "#2962ff",
                  <Activity className="w-4 h-4" />,
                  movers?.most_active ?? [],
                  true
                )}
              </div>
            </>
          )}

          {/* TAB 2: SECTOR HEATMAP */}
          {tab === "heatmap" && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-1.5 p-1 rounded-full bg-[var(--oc-surface)] border border-[var(--oc-border)] text-xs">
                  {(
                    [
                      { id: "US", label: "VS Large-Caps" },
                      { id: "EU", label: "Europa Toppers" },
                    ] as const
                  ).map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => setHeatmapRegion(r.id)}
                      className={`px-3.5 py-1.5 rounded-full font-medium transition ${
                        heatmapRegion === r.id
                          ? "bg-[var(--oc-accent)] text-[var(--oc-accent-fg)] font-semibold"
                          : "text-[var(--oc-muted)] hover:text-[var(--oc-text)]"
                      }`}
                    >
                      {r.label}
                    </button>
                  ))}
                </div>

                {/* Legend */}
                <div className="flex items-center gap-2 text-[11px] font-mono">
                  <span className="px-2 py-0.5 rounded bg-[#f23645]/40 text-white">-3%+</span>
                  <span className="px-2 py-0.5 rounded bg-[#f23645]/15 text-[#f23645]">-1%</span>
                  <span className="px-2 py-0.5 rounded bg-[var(--oc-elevated)] text-[var(--oc-muted)]">0%</span>
                  <span className="px-2 py-0.5 rounded bg-[#089981]/15 text-[#089981]">+1%</span>
                  <span className="px-2 py-0.5 rounded bg-[#089981]/40 text-white">+3%+</span>
                </div>
              </div>

              {loadingHeatmap && heatmapBySector.length === 0 ? (
                <div className="rounded-3xl bg-[var(--oc-surface)] border border-[var(--oc-border)] p-12 text-center text-sm text-[var(--oc-muted)]">
                  {isNl ? "Sector-heatmap laden..." : "Loading sector heatmap..."}
                </div>
              ) : (
                <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
                  {heatmapBySector.map((group) => {
                    const secUp = group.avgChg >= 0;
                    const maxTileCap = Math.max(
                      1,
                      ...group.items.map((t) => t.market_cap)
                    );
                    return (
                      <div
                        key={group.sector}
                        className="rounded-3xl bg-[var(--oc-surface)] border border-[var(--oc-border)] p-4 space-y-3"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold uppercase tracking-wider text-[var(--oc-text)]">
                            {translateSector(group.sector, language)}
                          </span>
                          <span
                            className={`text-xs font-mono font-semibold px-2 py-0.5 rounded-full ${
                              secUp
                                ? "bg-[#089981]/15 text-[#089981]"
                                : "bg-[#f23645]/15 text-[#f23645]"
                            }`}
                          >
                            {secUp ? "+" : ""}
                            {group.avgChg.toFixed(2)}%
                          </span>
                        </div>

                        <div className="flex flex-wrap gap-2">
                          {group.items.map((tile) => {
                            const style = getHeatmapTileStyle(tile.change_percent);
                            const weight = Math.max(
                              1,
                              Math.round((tile.market_cap / maxTileCap) * 3)
                            );
                            const isUp = tile.change_percent >= 0;
                            return (
                              <button
                                key={tile.symbol}
                                type="button"
                                onClick={() => openInTerminal(tile.symbol, tile.name)}
                                title={`${tile.name} · ${tile.price.toFixed(2)} ${tile.currency} (${isUp ? "+" : ""}${tile.change_percent.toFixed(2)}%)`}
                                style={{
                                  backgroundColor: style.bg,
                                  borderColor: style.border,
                                  color: style.text,
                                  flexGrow: weight,
                                  flexBasis: weight >= 2 ? "44%" : "29%",
                                }}
                                className="rounded-2xl border p-3 text-left hover:scale-[1.02] transition-transform min-h-[76px] flex flex-col justify-between"
                              >
                                <div className="flex items-center justify-between gap-1">
                                  <span className="font-mono text-xs font-bold truncate">
                                    {tile.symbol}
                                  </span>
                                  <span className="font-mono text-xs font-semibold shrink-0">
                                    {isUp ? "+" : ""}
                                    {tile.change_percent.toFixed(2)}%
                                  </span>
                                </div>
                                <div className="flex items-center justify-between text-[10px] opacity-85 gap-1">
                                  <span className="truncate">{tile.name}</span>
                                  <span className="font-mono shrink-0">
                                    {tile.price.toFixed(2)}
                                  </span>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}

          {/* TAB 3: LIVE YAHOO SCREENER */}
          {tab === "screener" && (
            <>
              {/* Quick Screener Presets + Filters */}
              <div className="rounded-3xl bg-[var(--oc-surface)] border border-[var(--oc-border)] p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="text-xs font-semibold uppercase tracking-wider text-[var(--oc-muted)]">
                    {isNl ? "Yahoo Live Screener Filters" : "Yahoo Live Screener Filters"}
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 text-xs">
                    <button
                      type="button"
                      onClick={() =>
                        setFilter({
                          region: "US",
                          sector: "ALL",
                          min_market_cap: 10_000_000_000,
                          max_pe: 15,
                          min_dividend: null,
                          sort_by: "intradaymarketcap",
                          sort_dir: "DESC",
                        })
                      }
                      className="px-3 py-1 rounded-full bg-[var(--oc-elevated)] hover:border-[var(--oc-accent)] border border-[var(--oc-border)] transition"
                    >
                      {isNl ? "Value (P/E < 15)" : "Value (P/E < 15)"}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setFilter({
                          region: "ALL",
                          sector: "ALL",
                          min_market_cap: 10_000_000_000,
                          max_pe: null,
                          min_dividend: 3,
                          sort_by: "dividendyield",
                          sort_dir: "DESC",
                        })
                      }
                      className="px-3 py-1 rounded-full bg-[var(--oc-elevated)] hover:border-[var(--oc-accent)] border border-[var(--oc-border)] transition"
                    >
                      {isNl ? "Hoog Dividend (> 3%)" : "High Dividend (> 3%)"}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setFilter({
                          region: "US",
                          sector: "Technology",
                          min_market_cap: 50_000_000_000,
                          max_pe: null,
                          min_dividend: null,
                          sort_by: "percentchange",
                          sort_dir: "DESC",
                        })
                      }
                      className="px-3 py-1 rounded-full bg-[var(--oc-elevated)] hover:border-[var(--oc-accent)] border border-[var(--oc-border)] transition"
                    >
                      {isNl ? "Tech Stijgers" : "Tech Momentum"}
                    </button>
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 lg:grid-cols-6 gap-3 text-xs">
                  <div>
                    <label className="block text-[11px] text-[var(--oc-muted)] mb-1">
                      {isNl ? "Regio" : "Region"}
                    </label>
                    <select
                      value={filter.region}
                      onChange={(e) =>
                        setFilter({
                          ...filter,
                          region: e.target.value as ScreenerFilter["region"],
                        })
                      }
                      className="w-full bg-[var(--oc-elevated)] border border-[var(--oc-border)] rounded-xl px-3 py-2 outline-none"
                    >
                      <option value="ALL">{isNl ? "Wereldwijd" : "Global"}</option>
                      <option value="US">{isNl ? "Verenigde Staten" : "United States"}</option>
                      <option value="EU">{isNl ? "Europa" : "Europe"}</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] text-[var(--oc-muted)] mb-1">
                      Sector
                    </label>
                    <select
                      value={filter.sector}
                      onChange={(e) =>
                        setFilter({ ...filter, sector: e.target.value })
                      }
                      className="w-full bg-[var(--oc-elevated)] border border-[var(--oc-border)] rounded-xl px-3 py-2 outline-none"
                    >
                      {YAHOO_SECTORS.map((sec) => (
                        <option key={sec} value={sec}>
                          {sec === "ALL"
                            ? isNl
                              ? "Alle Sectoren"
                              : "All Sectors"
                            : translateSector(sec, language)}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] text-[var(--oc-muted)] mb-1">
                      Market Cap
                    </label>
                    <select
                      value={filter.min_market_cap ?? 0}
                      onChange={(e) => {
                        const v = Number(e.target.value);
                        setFilter({ ...filter, min_market_cap: v > 0 ? v : null });
                      }}
                      className="w-full bg-[var(--oc-elevated)] border border-[var(--oc-border)] rounded-xl px-3 py-2 outline-none"
                    >
                      <option value={0}>{isNl ? "Alle groottes" : "Any"}</option>
                      <option value={2_000_000_000}>&gt; $2B (Mid+)</option>
                      <option value={10_000_000_000}>&gt; $10B (Large)</option>
                      <option value={100_000_000_000}>&gt; $100B (Mega)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] text-[var(--oc-muted)] mb-1">
                      Max P/E
                    </label>
                    <select
                      value={filter.max_pe ?? 0}
                      onChange={(e) => {
                        const v = Number(e.target.value);
                        setFilter({ ...filter, max_pe: v > 0 ? v : null });
                      }}
                      className="w-full bg-[var(--oc-elevated)] border border-[var(--oc-border)] rounded-xl px-3 py-2 outline-none"
                    >
                      <option value={0}>{isNl ? "Geen limiet" : "Any"}</option>
                      <option value={15}>&lt; 15x</option>
                      <option value={25}>&lt; 25x</option>
                      <option value={40}>&lt; 40x</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] text-[var(--oc-muted)] mb-1">
                      Min Dividend
                    </label>
                    <select
                      value={filter.min_dividend ?? 0}
                      onChange={(e) => {
                        const v = Number(e.target.value);
                        setFilter({ ...filter, min_dividend: v > 0 ? v : null });
                      }}
                      className="w-full bg-[var(--oc-elevated)] border border-[var(--oc-border)] rounded-xl px-3 py-2 outline-none"
                    >
                      <option value={0}>{isNl ? "Alle" : "Any"}</option>
                      <option value={1}>&gt; 1%</option>
                      <option value={3}>&gt; 3%</option>
                      <option value={5}>&gt; 5%</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] text-[var(--oc-muted)] mb-1">
                      {isNl ? "Sorteer op" : "Sort by"}
                    </label>
                    <select
                      value={`${filter.sort_by}:${filter.sort_dir}`}
                      onChange={(e) => {
                        const [sb, sd] = e.target.value.split(":");
                        setFilter({
                          ...filter,
                          sort_by: sb,
                          sort_dir: sd as "DESC" | "ASC",
                        });
                      }}
                      className="w-full bg-[var(--oc-elevated)] border border-[var(--oc-border)] rounded-xl px-3 py-2 outline-none"
                    >
                      <option value="intradaymarketcap:DESC">Market Cap ↓</option>
                      <option value="percentchange:DESC">
                        {isNl ? "Stijgers %" : "Gainers %"} ↓
                      </option>
                      <option value="percentchange:ASC">
                        {isNl ? "Dalers %" : "Losers %"} ↑
                      </option>
                      <option value="dayvolume:DESC">Volume ↓</option>
                      <option value="peratio.lasttwelvemonths:ASC">
                        P/E ({isNl ? "Laagste" : "Lowest"}) ↑
                      </option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Screener Table */}
              <div className="rounded-3xl bg-[var(--oc-surface)] border border-[var(--oc-border)] overflow-hidden">
                <div className="px-6 py-3.5 border-b border-[var(--oc-border)] flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-[var(--oc-muted)]">
                    {screenerResults.length} {isNl ? "Resultaten" : "Results"}
                  </span>
                  {loadingScreener && (
                    <span className="text-xs text-[var(--oc-muted)]">
                      {isNl ? "Screener laden..." : "Running screener..."}
                    </span>
                  )}
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-xs sm:text-sm">
                    <thead>
                      <tr className="border-b border-[var(--oc-border)] bg-[var(--oc-elevated)]/40 text-left text-[11px] text-[var(--oc-muted)]">
                        <th className="px-6 py-3">Ticker</th>
                        <th className="px-4 py-3">Sector</th>
                        <th className="px-4 py-3 text-right">
                          {isNl ? "Koers" : "Price"}
                        </th>
                        <th className="px-4 py-3 text-right">24u %</th>
                        <th className="px-4 py-3 text-right">Market Cap</th>
                        <th className="px-4 py-3 text-right">P/E</th>
                        <th className="px-4 py-3 text-right">Div %</th>
                        <th className="px-6 py-3 text-right"></th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--oc-border)] font-mono">
                      {screenerResults.map((row) => {
                        const isUp = row.change_percent >= 0;
                        return (
                          <tr
                            key={row.symbol}
                            onClick={() => openInTerminal(row.symbol, row.name)}
                            className="hover:bg-[var(--oc-elevated)]/50 cursor-pointer transition"
                          >
                            <td className="px-6 py-3 font-sans">
                              <div className="font-mono font-semibold text-xs sm:text-sm">
                                {row.symbol}
                              </div>
                              <div className="text-[11px] text-[var(--oc-muted)] truncate max-w-[200px]">
                                {row.name}
                              </div>
                            </td>
                            <td className="px-4 py-3 font-sans text-xs text-[var(--oc-muted)]">
                              {row.sector ? translateSector(row.sector, language) : "—"}
                            </td>
                            <td className="px-4 py-3 text-right">
                              {row.price.toFixed(2)}{" "}
                              <span className="text-[10px] text-[var(--oc-muted)]">
                                {row.currency}
                              </span>
                            </td>
                            <td
                              className={`px-4 py-3 text-right font-semibold ${
                                isUp ? "text-[#089981]" : "text-[#f23645]"
                              }`}
                            >
                              {isUp ? "+" : ""}
                              {row.change_percent.toFixed(2)}%
                            </td>
                            <td className="px-4 py-3 text-right">
                              {formatCompactNum(
                                row.market_cap,
                                row.currency === "EUR" ? "€" : "$"
                              )}
                            </td>
                            <td className="px-4 py-3 text-right">
                              {row.trailing_pe !== null && row.trailing_pe > 0
                                ? `${row.trailing_pe.toFixed(1)}x`
                                : "—"}
                            </td>
                            <td className="px-4 py-3 text-right text-[#f59e0b]">
                              {row.dividend_yield !== null && row.dividend_yield > 0
                                ? `${row.dividend_yield.toFixed(2)}%`
                                : "—"}
                            </td>
                            <td
                              className="px-6 py-3 text-right"
                              onClick={(e) => {
                                e.stopPropagation();
                                openCompanyDashboard(row.symbol, row.name);
                              }}
                            >
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[var(--oc-elevated)] hover:border-[var(--oc-accent)] border border-[var(--oc-border)] text-[11px] font-sans font-medium">
                                Info
                                <ArrowUpRight className="w-3 h-3" />
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                      {!loadingScreener && screenerResults.length === 0 && (
                        <tr>
                          <td
                            colSpan={8}
                            className="px-6 py-10 text-center font-sans text-xs text-[var(--oc-muted)]"
                          >
                            {isNl
                              ? "Geen aandelen gevonden voor deze filtercombinatie."
                              : "No stocks matched these filters."}
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
