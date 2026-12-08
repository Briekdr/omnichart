import React, { useEffect, useState } from "react";
import {
  Activity,
  ArrowLeftRight,
  BarChart2,
  Bot,
  Briefcase,
  CandlestickChart,
  Columns2,
  Grid2x2,
  Home,
  LayoutGrid,
  LineChart,
  Maximize2,
  PanelRightClose,
  PanelRightOpen,
  Plus,
  Radar,
  Rows2,
  Search,
  Settings,
  Square,
  TrendingUp,
  X,
} from "lucide-react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { useTerminalStore } from "../store/useTerminalStore";
import {
  ChartType,
  IndicatorType,
  LayoutMode,
  Timeframe,
} from "../types/market";
import { isTauriEnv, searchSymbols, SymbolSearchResult } from "../services/marketData";
import { TRANSLATIONS } from "../utils/i18n";
import { OmniChartLogo } from "./OmniChartLogo";

const TIMEFRAMES: Timeframe[] = ["1m", "5m", "15m", "1h", "4h", "1d", "1w"];

const QUICK_SYMBOLS = [
  { symbol: "BTCUSDT", label: "BTC/USDT", tag: "Crypto" },
  { symbol: "ETHUSDT", label: "ETH/USDT", tag: "Crypto" },
  { symbol: "SOLUSDT", label: "SOL/USDT", tag: "Crypto" },
  { symbol: "AAPL", label: "Apple", tag: "Stock" },
  { symbol: "NVDA", label: "NVIDIA", tag: "Stock" },
  { symbol: "SPY", label: "S&P 500", tag: "ETF" },
  { symbol: "EURUSD=X", label: "EUR/USD", tag: "Forex" },
  { symbol: "GC=F", label: "Gold", tag: "Commodity" },
  { symbol: "CL=F", label: "WTI Oil", tag: "Commodity" },
];

const INDICATOR_PRESETS: Array<{
  type: IndicatorType;
  label: string;
  defaultPeriod: number;
  color: string;
  desc: string;
}> = [
  { type: "EMA", label: "EMA", defaultPeriod: 20, color: "#2962ff", desc: "Exponential Moving Average" },
  { type: "SMA", label: "SMA", defaultPeriod: 50, color: "#a855f7", desc: "Simple Moving Average" },
  { type: "BB", label: "Bollinger Bands", defaultPeriod: 20, color: "#06b6d4", desc: "20-perioden, 2 StdDev" },
  { type: "VWAP", label: "VWAP", defaultPeriod: 14, color: "#eab308", desc: "Volume Weighted Avg Price" },
  { type: "RSI", label: "RSI", defaultPeriod: 14, color: "#ec4899", desc: "Relative Strength Index" },
  { type: "MACD", label: "MACD", defaultPeriod: 12, color: "#10b981", desc: "12, 26, 9 Momentum" },
];

export const TopBar: React.FC = () => {
  const {
    language,
    layout,
    panes,
    activePaneId,
    showRightPanel,
    setLayout,
    setActiveSymbol,
    setActiveTimeframe,
    setActiveChartType,
    addIndicatorToActivePane,
    toggleRightPanel,
    openSettings,
    openPortfolio,
    openCompare,
    openRadar,
    setRightPanelTab,
    setActiveView,
  } = useTerminalStore();

  const t = TRANSLATIONS[language];
  const activePane = panes.find((p) => p.id === activePaneId) ?? panes[0];

  const [symbolInput, setSymbolInput] = useState("");
  const [searchResults, setSearchResults] = useState<SymbolSearchResult[]>([]);
  const [showSymbolMenu, setShowSymbolMenu] = useState(false);
  const [showIndMenu, setShowIndMenu] = useState(false);
  const [showLayoutMenu, setShowLayoutMenu] = useState(false);
  const [customPeriod, setCustomPeriod] = useState(20);

  useEffect(() => {
    const q = symbolInput.trim();
    if (q.length < 2) {
      setSearchResults([]);
      return;
    }
    let active = true;
    const timer = window.setTimeout(async () => {
      const res = await searchSymbols(q);
      if (active) setSearchResults(res);
    }, 220);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [symbolInput]);

  const handleSymbolSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = symbolInput.trim();
    if (!q) return;
    if (searchResults.length > 0) {
      setActiveSymbol(searchResults[0].symbol, searchResults[0].name);
    } else {
      const res = await searchSymbols(q);
      if (res.length > 0) {
        setActiveSymbol(res[0].symbol, res[0].name);
      } else {
        setActiveSymbol(q);
      }
    }
    setSymbolInput("");
    setSearchResults([]);
    setShowSymbolMenu(false);
  };

  const chartTypes: Array<{ id: ChartType; label: string; icon: React.ReactNode }> = [
    { id: "candlestick", label: "Candles", icon: <CandlestickChart className="w-3.5 h-3.5" /> },
    { id: "hollow", label: "Hollow", icon: <BarChart2 className="w-3.5 h-3.5" /> },
    { id: "line", label: "Line", icon: <LineChart className="w-3.5 h-3.5" /> },
    { id: "area", label: "Area", icon: <TrendingUp className="w-3.5 h-3.5" /> },
  ];

  const layouts: Array<{ id: LayoutMode; label: string; icon: React.ReactNode }> = [
    { id: "1", label: t.layout1, icon: <Square className="w-3.5 h-3.5" /> },
    { id: "2h", label: t.layout2h, icon: <Columns2 className="w-3.5 h-3.5" /> },
    { id: "2v", label: t.layout2v, icon: <Rows2 className="w-3.5 h-3.5" /> },
    { id: "4", label: t.layout4, icon: <Grid2x2 className="w-3.5 h-3.5" /> },
  ];

  return (
    <header className="h-13 py-1.5 px-3 rounded-2xl bg-[var(--oc-surface)] border border-[var(--oc-border)] flex items-center justify-between gap-2 z-30 shrink-0">
      {/* Left: Home & Symbol Search & Timeframes */}
      <div className="flex items-center gap-2.5">
        <button
          onClick={() => setActiveView("home")}
          title="Home"
          className="flex items-center gap-2 px-2.5 py-1 rounded-full bg-[var(--oc-bg)] hover:bg-[var(--oc-elevated)] border border-[var(--oc-border)] transition"
        >
          <OmniChartLogo size={22} />
          <Home className="w-3.5 h-3.5 text-[var(--oc-muted)]" />
        </button>

        {/* Pill Symbol Search */}
        <div className="relative">
          <form onSubmit={handleSymbolSubmit} className="flex items-center">
            <div className="relative flex items-center">
              <Search className="w-3.5 h-3.5 text-[var(--oc-muted)] absolute left-3 pointer-events-none" />
              <input
                type="text"
                value={symbolInput}
                onFocus={() => setShowSymbolMenu(true)}
                onChange={(e) => setSymbolInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Escape") {
                    setShowSymbolMenu(false);
                    setSymbolInput("");
                    e.currentTarget.blur();
                  }
                }}
                placeholder={`${language === "nl" ? "Zoek ticker..." : "Search ticker..."} (${activePane.symbol})`}
                className="w-44 sm:w-56 bg-[var(--oc-bg)] border border-[var(--oc-border)] focus:border-[var(--oc-accent)] rounded-full pl-8 pr-7 py-1.5 text-xs font-mono text-[var(--oc-text)] placeholder-[var(--oc-muted)] outline-none transition"
              />
              {symbolInput && (
                <button
                  type="button"
                  onClick={() => {
                    setSymbolInput("");
                    setSearchResults([]);
                  }}
                  className="absolute right-2.5 text-[var(--oc-muted)] hover:text-[var(--oc-text)] transition"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </form>

          {showSymbolMenu && (
            <>
              <div
                className="fixed inset-0 z-40"
                onClick={() => setShowSymbolMenu(false)}
              />
              <div className="absolute left-0 top-10 w-80 bg-[var(--oc-surface)] border border-[var(--oc-border)] rounded-2xl shadow-2xl z-50 p-2">
                <div className="text-[10px] uppercase tracking-wider text-[var(--oc-muted)] px-2.5 pb-1.5">
                  {searchResults.length > 0 ? t.searchResults : t.quickMarketsHint}
                </div>
                <div className="max-h-64 overflow-y-auto space-y-0.5">
                  {searchResults.length > 0
                    ? searchResults.map((item) => (
                        <button
                          key={`${item.symbol}-${item.exchange}`}
                          type="button"
                          onClick={() => {
                            setActiveSymbol(item.symbol, item.name);
                            setShowSymbolMenu(false);
                            setSymbolInput("");
                            setSearchResults([]);
                          }}
                          className="w-full flex items-center justify-between px-3 py-2 rounded-xl hover:bg-[var(--oc-elevated)] text-left transition"
                        >
                          <div className="min-w-0 pr-2">
                            <span className="text-xs font-mono font-semibold">
                              {item.symbol}
                            </span>
                            <span className="text-xs text-[var(--oc-muted)] ml-2 truncate">
                              {item.name}
                            </span>
                          </div>
                          <span className="text-[10px] px-2 py-0.5 rounded-full bg-[var(--oc-bg)] text-[var(--oc-muted)] shrink-0">
                            {item.exchange || item.quote_type}
                          </span>
                        </button>
                      ))
                    : QUICK_SYMBOLS.map((item) => (
                        <button
                          key={item.symbol}
                          type="button"
                          onClick={() => {
                            setActiveSymbol(item.symbol, item.label);
                            setShowSymbolMenu(false);
                            setSymbolInput("");
                          }}
                          className="w-full flex items-center justify-between px-3 py-2 rounded-xl hover:bg-[var(--oc-elevated)] text-left transition"
                        >
                          <div>
                            <span className="text-xs font-mono font-semibold">
                              {item.symbol}
                            </span>
                            <span className="text-xs text-[var(--oc-muted)] ml-2">
                              {item.label}
                            </span>
                          </div>
                          <span className="text-[10px] px-2 py-0.5 rounded-full bg-[var(--oc-bg)] text-[var(--oc-muted)]">
                            {item.tag}
                          </span>
                        </button>
                      ))}
                </div>
              </div>
            </>
          )}
        </div>

        {/* Segmented Pill Timeframes */}
        <div className="flex items-center bg-[var(--oc-bg)] border border-[var(--oc-border)] rounded-full p-0.5 gap-0.5">
          {TIMEFRAMES.map((tf) => {
            const active = activePane.timeframe === tf;
            return (
              <button
                key={tf}
                onClick={() => setActiveTimeframe(tf)}
                className={`px-2.5 py-1 rounded-full text-xs font-mono transition ${
                  active
                    ? "bg-[var(--oc-accent)] text-[var(--oc-accent-fg)] font-semibold"
                    : "text-[var(--oc-muted)] hover:text-[var(--oc-text)]"
                }`}
              >
                {tf}
              </button>
            );
          })}
        </div>

        {/* Segmented Pill Chart Types */}
        <div className="hidden md:flex items-center bg-[var(--oc-bg)] border border-[var(--oc-border)] rounded-full p-0.5 gap-0.5">
          {chartTypes.map((ct) => (
            <button
              key={ct.id}
              title={ct.label}
              onClick={() => setActiveChartType(ct.id)}
              className={`p-1.5 rounded-full transition ${
                activePane.chartType === ct.id
                  ? "bg-[var(--oc-accent)] text-[var(--oc-accent-fg)]"
                  : "text-[var(--oc-muted)] hover:text-[var(--oc-text)]"
              }`}
            >
              {ct.icon}
            </button>
          ))}
        </div>

        {/* Unlimited Indicators Pill */}
        <div className="relative">
          <button
            onClick={() => setShowIndMenu(!showIndMenu)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[var(--oc-bg)] hover:bg-[var(--oc-elevated)] border border-[var(--oc-border)] text-xs font-medium transition"
          >
            <Activity className="w-3.5 h-3.5 text-[var(--oc-accent)]" />
            <span>{t.indicators}</span>
            <span className="text-[10px] px-1.5 rounded-full bg-[var(--oc-accent)]/20 text-[var(--oc-accent)]">
              ∞
            </span>
          </button>

          {showIndMenu && (
            <>
              <div
                className="fixed inset-0 z-40"
                onClick={() => setShowIndMenu(false)}
              />
              <div className="absolute left-0 top-10 w-72 bg-[var(--oc-surface)] border border-[var(--oc-border)] rounded-2xl shadow-2xl z-50 p-3">
                <div className="flex items-center justify-between mb-2 pb-2 border-b border-[var(--oc-border)]">
                  <span className="text-xs font-semibold">
                    {t.unlimitedIndicators}
                  </span>
                  <div className="flex items-center gap-1.5 text-[11px] text-[var(--oc-muted)]">
                    <span>{t.period}:</span>
                    <input
                      type="number"
                      min={2}
                      max={300}
                      value={customPeriod}
                      onChange={(e) =>
                        setCustomPeriod(Math.max(2, Number(e.target.value) || 20))
                      }
                      className="w-12 bg-[var(--oc-bg)] border border-[var(--oc-border)] rounded-lg px-1 py-0.5 text-[var(--oc-text)] text-center font-mono"
                    />
                  </div>
                </div>
                <div className="space-y-1">
                  {INDICATOR_PRESETS.map((ind) => (
                    <button
                      key={ind.type}
                      onClick={() => {
                        const p =
                          ind.type === "EMA" || ind.type === "SMA"
                            ? customPeriod
                            : ind.defaultPeriod;
                        addIndicatorToActivePane(ind.type, p, ind.color);
                      }}
                      className="w-full flex items-center justify-between px-2.5 py-2 rounded-xl hover:bg-[var(--oc-elevated)] text-left transition"
                    >
                      <div>
                        <div className="text-xs font-medium flex items-center gap-1.5">
                          <span
                            className="w-2 h-2 rounded-full"
                            style={{ backgroundColor: ind.color }}
                          />
                          {ind.label}
                        </div>
                        <div className="text-[10px] text-[var(--oc-muted)]">
                          {ind.desc}
                        </div>
                      </div>
                      <Plus className="w-3.5 h-3.5 text-[var(--oc-accent)]" />
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Right: Radar, Compare, Portfolio, AI, Layout, Fullscreen, Settings, Sidebar Toggle */}
      <div className="flex items-center gap-1.5">
        <button
          onClick={openRadar}
          className="hidden xl:flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[var(--oc-bg)] hover:bg-[var(--oc-elevated)] border border-[var(--oc-border)] text-xs font-medium transition"
        >
          <Radar className="w-3.5 h-3.5 text-[#f59e0b]" />
          <span>{language === "nl" ? "Radar" : "Radar"}</span>
        </button>

        <button
          onClick={openCompare}
          className="hidden xl:flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[var(--oc-bg)] hover:bg-[var(--oc-elevated)] border border-[var(--oc-border)] text-xs font-medium transition"
        >
          <ArrowLeftRight className="w-3.5 h-3.5 text-[var(--oc-accent)]" />
          <span>{language === "nl" ? "Vergelijken" : "Compare"}</span>
        </button>

        <button
          onClick={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            openPortfolio({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
          }}
          className="hidden xl:flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[var(--oc-bg)] hover:bg-[var(--oc-elevated)] border border-[var(--oc-border)] text-xs font-medium transition"
        >
          <Briefcase className="w-3.5 h-3.5 text-[var(--oc-accent)]" />
          <span>{t.portfolio}</span>
        </button>

        <button
          onClick={() => setRightPanelTab("ai")}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[var(--oc-accent)] text-[var(--oc-accent-fg)] hover:opacity-90 text-xs font-semibold transition"
          title={t.aiAnalysisBtn}
        >
          <Bot className="w-3.5 h-3.5" />
          <span className="hidden lg:inline">{t.aiAnalysisBtn}</span>
        </button>

        {/* Layout Picker */}
        <div className="relative">
          <button
            onClick={() => setShowLayoutMenu(!showLayoutMenu)}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-[var(--oc-bg)] hover:bg-[var(--oc-elevated)] border border-[var(--oc-border)] text-xs transition"
          >
            <LayoutGrid className="w-3.5 h-3.5" />
            <span className="hidden sm:inline font-mono">{layout}</span>
          </button>

          {showLayoutMenu && (
            <>
              <div
                className="fixed inset-0 z-40"
                onClick={() => setShowLayoutMenu(false)}
              />
              <div className="absolute right-0 top-10 w-48 bg-[var(--oc-surface)] border border-[var(--oc-border)] rounded-2xl shadow-2xl z-50 p-1.5 space-y-0.5">
                {layouts.map((l) => (
                  <button
                    key={l.id}
                    onClick={() => {
                      setLayout(l.id);
                      setShowLayoutMenu(false);
                    }}
                    className={`w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs transition ${
                      layout === l.id
                        ? "bg-[var(--oc-accent)] text-[var(--oc-accent-fg)] font-medium"
                        : "hover:bg-[var(--oc-elevated)]"
                    }`}
                  >
                    {l.icon}
                    <span>{l.label}</span>
                  </button>
                ))}
              </div>
            </>
          )}
        </div>

        <button
          onClick={async () => {
            if (!isTauriEnv()) return;
            const win = getCurrentWindow();
            await win.setFullscreen(!(await win.isFullscreen()));
          }}
          title="Fullscreen (F11)"
          className="p-1.5 rounded-full bg-[var(--oc-bg)] hover:bg-[var(--oc-elevated)] border border-[var(--oc-border)] text-[var(--oc-muted)] hover:text-[var(--oc-text)] transition"
        >
          <Maximize2 className="w-3.5 h-3.5" />
        </button>

        <button
          onClick={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            openSettings({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
          }}
          className="p-1.5 rounded-full bg-[var(--oc-bg)] hover:bg-[var(--oc-elevated)] border border-[var(--oc-border)] text-[var(--oc-muted)] hover:text-[var(--oc-text)] transition"
          title={t.settings}
        >
          <Settings className="w-3.5 h-3.5" />
        </button>

        <button
          onClick={toggleRightPanel}
          className="p-1.5 rounded-full bg-[var(--oc-bg)] hover:bg-[var(--oc-elevated)] border border-[var(--oc-border)] text-[var(--oc-muted)] hover:text-[var(--oc-text)] transition"
        >
          {showRightPanel ? (
            <PanelRightClose className="w-3.5 h-3.5" />
          ) : (
            <PanelRightOpen className="w-3.5 h-3.5" />
          )}
        </button>
      </div>
    </header>
  );
};
