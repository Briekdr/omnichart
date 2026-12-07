import React, { useEffect, useState } from "react";
import {
  ArrowRight,
  Bell,
  Bot,
  Briefcase,
  Calendar,
  Columns2,
  ExternalLink,
  Flame,
  Globe,
  Grid2x2,
  Maximize2,
  Newspaper,
  Search,
  Settings,
  Square,
} from "lucide-react";
import { useTerminalStore } from "../store/useTerminalStore";
import {
  fetchNews,
  fetchSentiment,
  fetchWatchlistQuotes,
  isTauriEnv,
  searchSymbols,
  SymbolSearchResult,
} from "../services/marketData";
import { LayoutMode, NewsItem, SentimentData } from "../types/market";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { TRANSLATIONS } from "../utils/i18n";

const QUICK_CHIPS = [
  { symbol: "BTCUSDT", label: "Bitcoin" },
  { symbol: "ETHUSDT", label: "Ethereum" },
  { symbol: "NVDA", label: "NVIDIA" },
  { symbol: "AAPL", label: "Apple" },
  { symbol: "SPY", label: "S&P 500" },
  { symbol: "EURUSD=X", label: "EUR/USD" },
  { symbol: "GC=F", label: "Goud" },
];

const MACRO_EVENTS = [
  { time: "14:30", region: "US", title: "CPI Inflatiecijfers" },
  { time: "20:00", region: "US", title: "FOMC Rente-besluit" },
  { time: "14:15", region: "EU", title: "ECB Rente-besluit" },
  { time: "14:30", region: "US", title: "Non-Farm Payrolls" },
];

export const HomeScreen: React.FC = () => {
  const {
    language,
    watchlist,
    portfolio,
    alerts,
    panes,
    activePaneId,
    setActiveView,
    setActiveSymbol,
    setLayout,
    setRightPanelTab,
    openSettings,
    openPortfolio,
    openWorldMap,
    updateWatchlistPrices,
  } = useTerminalStore();

  const t = TRANSLATIONS[language];

  const [query, setQuery] = useState("");
  const [searchResults, setSearchResults] = useState<SymbolSearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [now, setNow] = useState(new Date());
  const [sentiment, setSentiment] = useState<SentimentData | null>(null);
  const [news, setNews] = useState<NewsItem[]>([]);
  const [activeCategory, setActiveCategory] = useState<
    "all" | "crypto" | "stocks" | "forex" | "commodities"
  >("all");
  const [feedTab, setFeedTab] = useState<"news" | "macro">("news");

  const activePane = panes.find((p) => p.id === activePaneId) ?? panes[0];

  useEffect(() => {
    const t = window.setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      setSearchResults([]);
      setSearching(false);
      return;
    }
    let active = true;
    setSearching(true);
    const timer = window.setTimeout(async () => {
      const res = await searchSymbols(q);
      if (active) {
        setSearchResults(res);
        setSearching(false);
      }
    }, 220);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [query]);

  useEffect(() => {
    let mounted = true;
    const load = async () => {
      const syms = watchlist.map((w) => w.symbol);
      const [quotes, sent, headlines] = await Promise.all([
        fetchWatchlistQuotes(syms).catch(() => []),
        fetchSentiment().catch(() => null),
        fetchNews().catch(() => []),
      ]);
      if (!mounted) return;
      if (quotes.length > 0) updateWatchlistPrices(quotes);
      if (sent) setSentiment(sent);
      if (headlines.length > 0) setNews(headlines.slice(0, 5));
    };
    load();
    const timer = window.setInterval(load, 15000);
    return () => {
      mounted = false;
      clearInterval(timer);
    };
  }, [watchlist.length, updateWatchlistPrices]);

  const openChartWithSymbol = (symbol: string, name?: string) => {
    setActiveSymbol(symbol, name);
    setActiveView("terminal");
  };

  const openLayout = (mode: LayoutMode) => {
    setLayout(mode);
    setActiveView("terminal");
  };

  const openToolInTerminal = (tab: "watchlist" | "news" | "alerts" | "ai") => {
    setRightPanelTab(tab);
    setActiveView("terminal");
  };

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = query.trim();
    if (!q) return;
    if (searchResults.length > 0) {
      openChartWithSymbol(searchResults[0].symbol, searchResults[0].name);
      setQuery("");
      setSearchResults([]);
      return;
    }
    const res = await searchSymbols(q);
    if (res.length > 0) {
      openChartWithSymbol(res[0].symbol, res[0].name);
    } else {
      openChartWithSymbol(q);
    }
    setQuery("");
    setSearchResults([]);
  };

  const filteredWatchlist =
    activeCategory === "all"
      ? watchlist
      : watchlist.filter((w) => w.assetClass === activeCategory);

  const activeAlertsCount = alerts.filter((a) => a.active && !a.triggered).length;

  return (
    <div className="h-screen w-screen bg-[var(--oc-bg)] text-[var(--oc-text)] flex flex-col overflow-hidden relative transition-colors duration-200">
      {/* Minimal Top Navigation */}
      <header className="h-20 px-10 flex items-center justify-between shrink-0 z-10">
        <div className="flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-2xl bg-[var(--oc-accent)] text-[var(--oc-accent-fg)] flex items-center justify-center font-bold text-sm shadow-md">
            OC
          </div>
          <span className="font-semibold text-lg tracking-tight">
            OmniChart
          </span>
        </div>

        <div className="flex items-center gap-2.5">
          <div className="hidden md:flex items-center gap-2.5 px-4 py-2 rounded-full bg-[var(--oc-surface)] border border-[var(--oc-border)] text-sm text-[var(--oc-muted)] mr-1">
            <span className="w-2 h-2 rounded-full bg-[#089981]" />
            <span>{t.live}</span>
            <span className="opacity-30">•</span>
            <span className="font-mono text-[var(--oc-text)]">
              {now.toLocaleTimeString("nl-NL", {
                hour: "2-digit",
                minute: "2-digit",
              })}
            </span>
          </div>

          <button
            onClick={async () => {
              if (!isTauriEnv()) return;
              const win = getCurrentWindow();
              await win.setFullscreen(!(await win.isFullscreen()));
            }}
            title="Fullscreen (F11)"
            className="p-2.5 rounded-full bg-[var(--oc-surface)] hover:bg-[var(--oc-elevated)] border border-[var(--oc-border)] text-[var(--oc-muted)] hover:text-[var(--oc-text)] transition"
          >
            <Maximize2 className="w-4 h-4" />
          </button>

          <button
            onClick={(e) => {
              const r = e.currentTarget.getBoundingClientRect();
              openSettings({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
            }}
            title={t.settings}
            className="p-2.5 rounded-full bg-[var(--oc-surface)] hover:bg-[var(--oc-elevated)] border border-[var(--oc-border)] text-[var(--oc-muted)] hover:text-[var(--oc-text)] transition"
          >
            <Settings className="w-4 h-4" />
          </button>

          <button
            onClick={() => setActiveView("terminal")}
            className="flex items-center gap-2.5 px-5 py-2.5 rounded-full bg-[var(--oc-accent)] text-[var(--oc-accent-fg)] hover:opacity-90 text-sm font-semibold transition active:scale-[0.98]"
          >
            <span>{t.terminal}</span>
            <span className="font-mono opacity-85">{activePane.symbol}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 overflow-y-auto px-10 pb-10 z-10">
        <div className="max-w-[1520px] w-full mx-auto pt-4 space-y-10">
          {/* Centered Spotlight Search */}
          <section className="flex flex-col items-center text-center space-y-6">
            <h1 className="text-4xl sm:text-5xl font-semibold tracking-tight">
              {t.heroTitle}
            </h1>

            <form onSubmit={handleSearch} className="relative w-full max-w-3xl">
              <div className="relative flex items-center bg-[var(--oc-surface)] border border-[var(--oc-border)] focus-within:border-[var(--oc-accent)] rounded-full p-2 shadow-sm transition-all duration-200">
                <Search className="w-5 h-5 text-[var(--oc-muted)] ml-5 shrink-0" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={t.searchPlaceholder}
                  className="flex-1 bg-transparent px-4 py-3 text-base text-[var(--oc-text)] placeholder-[var(--oc-muted)] outline-none"
                />
                <button
                  type="submit"
                  className="px-7 py-3 rounded-full bg-[var(--oc-accent)] text-[var(--oc-accent-fg)] hover:opacity-90 text-sm font-semibold transition active:scale-[0.97] shrink-0"
                >
                  {t.open}
                </button>
              </div>

              {(searching || searchResults.length > 0) &&
                query.trim().length >= 2 && (
                  <div className="absolute left-0 right-0 top-16 bg-[var(--oc-surface)] border border-[var(--oc-border)] rounded-3xl shadow-2xl z-50 max-h-72 overflow-y-auto p-2 text-left">
                    {searching && searchResults.length === 0 ? (
                      <div className="px-4 py-3 text-xs text-[var(--oc-muted)]">
                        {t.searching}
                      </div>
                    ) : (
                      searchResults.map((r) => (
                        <button
                          key={`${r.symbol}-${r.exchange}`}
                          type="button"
                          onClick={() => {
                            openChartWithSymbol(r.symbol, r.name);
                            setQuery("");
                            setSearchResults([]);
                          }}
                          className="w-full flex items-center justify-between px-4 py-2.5 rounded-2xl hover:bg-[var(--oc-elevated)] transition"
                        >
                          <div className="min-w-0 pr-3">
                            <span className="text-xs font-mono font-semibold">
                              {r.symbol}
                            </span>
                            <span className="text-xs text-[var(--oc-muted)] ml-2.5 truncate">
                              {r.name}
                            </span>
                          </div>
                          <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-[var(--oc-elevated)] text-[var(--oc-muted)] shrink-0">
                            {r.exchange || r.quote_type}
                          </span>
                        </button>
                      ))
                    )}
                  </div>
                )}
            </form>

            {/* Quick Asset Pills */}
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              {QUICK_CHIPS.map((c) => (
                <button
                  key={c.symbol}
                  onClick={() => openChartWithSymbol(c.symbol, c.label)}
                  className="px-4 py-2 rounded-full bg-[var(--oc-surface)] hover:bg-[var(--oc-elevated)] border border-[var(--oc-border)] text-sm transition active:scale-[0.97]"
                >
                  {c.label}
                </button>
              ))}
            </div>

            {/* Compact Action Dock */}
            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
              <div className="flex items-center gap-1 p-1 rounded-full bg-[var(--oc-surface)] border border-[var(--oc-border)]">
                <button
                  onClick={() => openLayout("1")}
                  title="1 Grafiek"
                  className="flex items-center gap-1.5 px-3.5 py-2 rounded-full hover:bg-[var(--oc-elevated)] text-sm text-[var(--oc-muted)] hover:text-[var(--oc-text)] transition"
                >
                  <Square className="w-4 h-4" />
                  <span>1x</span>
                </button>
                <button
                  onClick={() => openLayout("2h")}
                  title="2 Grafieken naast elkaar"
                  className="flex items-center gap-1.5 px-3.5 py-2 rounded-full hover:bg-[var(--oc-elevated)] text-sm text-[var(--oc-muted)] hover:text-[var(--oc-text)] transition"
                >
                  <Columns2 className="w-4 h-4" />
                  <span>2x</span>
                </button>
                <button
                  onClick={() => openLayout("4")}
                  title="4 Grafieken Grid"
                  className="flex items-center gap-1.5 px-3.5 py-2 rounded-full hover:bg-[var(--oc-elevated)] text-sm text-[var(--oc-muted)] hover:text-[var(--oc-text)] transition"
                >
                  <Grid2x2 className="w-4 h-4" />
                  <span>4x</span>
                </button>
              </div>

              <button
                onClick={(e) => {
                  const r = e.currentTarget.getBoundingClientRect();
                  openPortfolio({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
                }}
                className="flex items-center gap-2 px-5 py-2.5 rounded-full bg-[var(--oc-surface)] hover:bg-[var(--oc-elevated)] border border-[var(--oc-border)] text-sm font-medium transition active:scale-[0.97]"
              >
                <Briefcase className="w-4 h-4 text-[var(--oc-accent)]" />
                <span>{t.portfolio} ({portfolio.length})</span>
              </button>

              <button
                onClick={openWorldMap}
                className="flex items-center gap-2 px-5 py-2.5 rounded-full bg-[var(--oc-surface)] hover:bg-[var(--oc-elevated)] border border-[var(--oc-border)] text-sm font-medium transition active:scale-[0.97]"
              >
                <Globe className="w-4 h-4 text-[var(--oc-accent)]" />
                <span>{t.worldMap}</span>
              </button>

              <button
                onClick={() => openToolInTerminal("ai")}
                className="flex items-center gap-2 px-5 py-2.5 rounded-full bg-[var(--oc-accent)] text-[var(--oc-accent-fg)] hover:opacity-90 text-sm font-medium transition active:scale-[0.97]"
              >
                <Bot className="w-4 h-4" />
                <span>{t.aiAnalyst}</span>
              </button>

              <button
                onClick={() => openToolInTerminal("alerts")}
                className="flex items-center gap-2 px-5 py-2.5 rounded-full bg-[var(--oc-surface)] hover:bg-[var(--oc-elevated)] border border-[var(--oc-border)] text-sm transition active:scale-[0.97]"
              >
                <Bell className="w-4 h-4 text-[#089981]" />
                <span>{t.alerts} ({activeAlertsCount})</span>
              </button>

              <button
                onClick={() => openToolInTerminal("news")}
                className="flex items-center gap-2 px-5 py-2.5 rounded-full bg-[var(--oc-surface)] hover:bg-[var(--oc-elevated)] border border-[var(--oc-border)] text-sm transition active:scale-[0.97]"
              >
                <Flame className="w-4 h-4 text-[#f59e0b]" />
                <span>
                  {t.sentiment} {sentiment ? `${sentiment.value}/100` : "—"}
                </span>
              </button>
            </div>
          </section>

          {/* Minimalist Watchlist & Feed */}
          <section className="grid lg:grid-cols-12 gap-8 items-start">
            {/* Clean Market Cards */}
            <div className="lg:col-span-8 space-y-4">
              <div className="flex items-center justify-between px-1">
                <h2 className="text-sm font-semibold uppercase tracking-wider text-[var(--oc-muted)]">
                  {t.markets}
                </h2>
                <div className="flex gap-1 p-1 rounded-full bg-[var(--oc-surface)] border border-[var(--oc-border)]">
                  {(
                    [
                      { id: "all", label: t.catAll },
                      { id: "crypto", label: t.catCrypto },
                      { id: "stocks", label: t.catStocks },
                      { id: "forex", label: t.catForex },
                      { id: "commodities", label: t.catCommodities },
                    ] as const
                  ).map((c) => (
                    <button
                      key={c.id}
                      onClick={() => setActiveCategory(c.id)}
                      className={`px-3.5 py-1.5 rounded-full text-xs transition ${
                        activeCategory === c.id
                          ? "bg-[var(--oc-accent)] text-[var(--oc-accent-fg)] font-medium"
                          : "text-[var(--oc-muted)] hover:text-[var(--oc-text)]"
                      }`}
                    >
                      {c.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-3.5">
                {filteredWatchlist.map((item) => {
                  const pct = item.changePercent ?? 0;
                  const isUp = pct >= 0;
                  return (
                    <button
                      key={item.symbol}
                      onClick={() => openChartWithSymbol(item.symbol, item.name)}
                      className="flex items-center justify-between px-5 py-4 rounded-2xl bg-[var(--oc-surface)] hover:bg-[var(--oc-elevated)] border border-[var(--oc-border)] transition-all duration-200 hover:-translate-y-0.5 text-left"
                    >
                      <div>
                        <div className="font-mono font-semibold text-base">
                          {item.symbol}
                        </div>
                        <div className="text-xs text-[var(--oc-muted)] mt-1">
                          {item.name}
                        </div>
                      </div>

                      <div className="text-right font-mono">
                        <div className="text-base font-medium">
                          {item.price !== undefined
                            ? item.price.toFixed(item.price < 10 ? 4 : 2)
                            : "—"}
                        </div>
                        {item.changePercent !== undefined && (
                          <span
                            className={`inline-block mt-1 px-2.5 py-0.5 rounded-full text-xs ${
                              isUp
                                ? "bg-[#089981]/15 text-[#089981]"
                                : "bg-[#f23645]/15 text-[#f23645]"
                            }`}
                          >
                            {isUp ? "+" : ""}
                            {pct.toFixed(2)}%
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Unified Curved News / Macro Card */}
            <div className="lg:col-span-4 rounded-3xl bg-[var(--oc-surface)] border border-[var(--oc-border)] p-6 space-y-5">
              <div className="flex items-center justify-between">
                <div className="flex gap-1 p-1 rounded-full bg-[var(--oc-bg)] border border-[var(--oc-border)]">
                  <button
                    onClick={() => setFeedTab("news")}
                    className={`flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs transition ${
                      feedTab === "news"
                        ? "bg-[var(--oc-accent)] text-[var(--oc-accent-fg)] font-medium"
                        : "text-[var(--oc-muted)] hover:text-[var(--oc-text)]"
                    }`}
                  >
                    <Newspaper className="w-3.5 h-3.5" />
                    <span>{t.news}</span>
                  </button>
                  <button
                    onClick={() => setFeedTab("macro")}
                    className={`flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs transition ${
                      feedTab === "macro"
                        ? "bg-[var(--oc-accent)] text-[var(--oc-accent-fg)] font-medium"
                        : "text-[var(--oc-muted)] hover:text-[var(--oc-text)]"
                    }`}
                  >
                    <Calendar className="w-3.5 h-3.5" />
                    <span>{t.calendar}</span>
                  </button>
                </div>

                <button
                  onClick={() => openToolInTerminal("news")}
                  className="text-xs text-[var(--oc-muted)] hover:text-[var(--oc-text)] transition"
                >
                  {t.openMore}
                </button>
              </div>

              {feedTab === "news" ? (
                <div className="divide-y divide-[var(--oc-border)]">
                  {news.length === 0 ? (
                    <div className="py-6 text-sm text-[var(--oc-muted)] text-center">
                      {t.loadingNews}
                    </div>
                  ) : (
                    news.map((item, idx) => (
                      <a
                        key={idx}
                        href={item.link}
                        target="_blank"
                        rel="noreferrer"
                        className="group flex items-start justify-between gap-3 py-3.5 first:pt-1 last:pb-1 hover:opacity-85 transition"
                      >
                        <div>
                          <div className="text-sm leading-snug line-clamp-2">
                            {item.title}
                          </div>
                          <div className="text-xs text-[var(--oc-muted)] mt-1">
                            {item.source}
                          </div>
                        </div>
                        <ExternalLink className="w-4 h-4 text-[var(--oc-muted)] shrink-0 mt-0.5 opacity-60 group-hover:opacity-100" />
                      </a>
                    ))
                  )}
                </div>
              ) : (
                <div className="divide-y divide-[var(--oc-border)]">
                  {MACRO_EVENTS.map((ev, i) => (
                    <div
                      key={i}
                      className="flex items-center justify-between py-3.5 first:pt-1 last:pb-1 text-sm"
                    >
                      <span>{ev.title}</span>
                      <span className="font-mono text-xs text-[var(--oc-muted)]">
                        {ev.region} • {ev.time}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
        </div>
      </main>
    </div>
  );
};
