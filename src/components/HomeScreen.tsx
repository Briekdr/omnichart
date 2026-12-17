import React, { useEffect, useState } from "react";
import {
  ArrowLeftRight,
  ArrowRight,
  Bell,
  Bot,
  Briefcase,
  Calendar,
  ChevronDown,
  Compass,
  ExternalLink,
  Flame,
  Globe,
  List,
  Maximize2,
  Newspaper,
  Radar,
  RefreshCw,
  Search,
  Settings,
  TrendingUp,
} from "lucide-react";
import { useTerminalStore } from "../store/useTerminalStore";
import {
  fetchNews,
  fetchPersonalCalendarEvents,
  fetchSentiment,
  fetchWatchlistQuotes,
  isTauriEnv,
  PersonalCalendarEvent,
  searchSymbols,
  SymbolSearchResult,
} from "../services/marketData";
import { NewsItem, SentimentData } from "../types/market";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { formatNewsTime, TRANSLATIONS } from "../utils/i18n";
import {
  BuyPotentialItem,
  fetchBuyPotentials,
  loadCachedBuyPotentials,
} from "../services/buyPotentials";
import { getOmniScoreColor } from "../utils/omniScore";
import { OmniChartLogo } from "./OmniChartLogo";

const MACRO_EVENTS = [
  { time: "14:30", region: "US", title: "CPI Inflatiecijfers" },
  { time: "20:00", region: "US", title: "FOMC Rente-besluit" },
  { time: "14:15", region: "EU", title: "ECB Rente-besluit" },
  { time: "14:30", region: "US", title: "Non-Farm Payrolls" },
];

const LiveClock: React.FC = () => {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const tmr = window.setInterval(() => setNow(new Date()), 5000);
    return () => clearInterval(tmr);
  }, []);
  return (
    <span className="font-mono text-[var(--oc-text)]">
      {now.toLocaleTimeString("nl-NL", {
        hour: "2-digit",
        minute: "2-digit",
      })}
    </span>
  );
};

export const HomeScreen: React.FC = () => {
  const {
    language,
    homeDockMode,
    watchlist,
    portfolio,
    alerts,
    panes,
    activePaneId,
    setActiveView,
    setActiveSymbol,
    setRightPanelTab,
    openSettings,
    openPortfolio,
    openWorldMap,
    openWatchlist,
    openCompare,
    openRadar,
    openCompanyDashboard,
    openOmniAI,
    openArticleReader,
    updateWatchlistPrices,
  } = useTerminalStore();

  const t = TRANSLATIONS[language];
  const [query, setQuery] = useState("");
  const [searchResults, setSearchResults] = useState<SymbolSearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [sentiment, setSentiment] = useState<SentimentData | null>(null);
  const [news, setNews] = useState<NewsItem[]>([]);
  const [activeCategory, setActiveCategory] = useState<
    "all" | "crypto" | "stocks" | "forex" | "commodities"
  >("all");
  const [feedTab, setFeedTab] = useState<"news" | "macro">("news");
  const [showExploreMenu, setShowExploreMenu] = useState(false);
  const [calendarEvents, setCalendarEvents] = useState<PersonalCalendarEvent[]>([]);
  const [calendarLoading, setCalendarLoading] = useState(false);
  const [buyPotentials, setBuyPotentials] = useState<BuyPotentialItem[]>(
    () => loadCachedBuyPotentials() ?? []
  );
  const [buyPotentialsBusy, setBuyPotentialsBusy] = useState(false);

  const loadTopPotentials = async (force = false) => {
    setBuyPotentialsBusy(true);
    try {
      const items = await fetchBuyPotentials(
        watchlist.map((w) => w.symbol),
        language === "nl" ? "nl" : "en",
        force
      );
      setBuyPotentials(items);
    } finally {
      setBuyPotentialsBusy(false);
    }
  };

  useEffect(() => {
    let active = true;
    const cached = loadCachedBuyPotentials();
    if (cached && cached.length > 0) {
      setBuyPotentials(cached);
      return;
    }
    setBuyPotentialsBusy(true);
    fetchBuyPotentials(
      watchlist.map((w) => w.symbol),
      language === "nl" ? "nl" : "en",
      false
    )
      .then((items) => {
        if (active) setBuyPotentials(items);
      })
      .finally(() => {
        if (active) setBuyPotentialsBusy(false);
      });
    return () => {
      active = false;
    };
  }, [language]);

  useEffect(() => {
    if (feedTab !== "macro") return;
    let active = true;
    setCalendarLoading(true);
    fetchPersonalCalendarEvents([...portfolio, ...watchlist], language)
      .then((evs) => {
        if (active) setCalendarEvents(evs);
      })
      .finally(() => {
        if (active) setCalendarLoading(false);
      });
    return () => {
      active = false;
    };
  }, [feedTab, portfolio, watchlist, language]);

  const activePane = panes.find((p) => p.id === activePaneId) ?? panes[0];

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

  const openToolInTerminal = (tab: "watchlist" | "news" | "alerts" | "ai") => {
    setRightPanelTab(tab);
    setActiveView("terminal");
  };

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = query.trim();
    if (!q) return;
    if (searchResults.length > 0) {
      openCompanyDashboard(searchResults[0].symbol, searchResults[0].name);
      setQuery("");
      setSearchResults([]);
      return;
    }
    const res = await searchSymbols(q);
    if (res.length > 0) {
      openCompanyDashboard(res[0].symbol, res[0].name);
    } else {
      openCompanyDashboard(q);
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
      {/* Clean Minimal Top Bar */}
      <header className="h-20 px-10 flex items-center justify-between shrink-0 z-10">
        <div className="flex items-center gap-3">
          <OmniChartLogo size={36} />
          <span className="font-semibold text-lg tracking-tight">
            OmniChart
          </span>
        </div>

        <div className="flex items-center gap-1.5 p-1.5 rounded-full bg-[var(--oc-surface)] border border-[var(--oc-border)]">
          <div className="hidden md:flex items-center gap-2 px-3.5 py-1.5 text-xs text-[var(--oc-muted)]">
            <span className="w-2 h-2 rounded-full bg-[#089981]" />
            <span>{t.live}</span>
            <span className="opacity-30">•</span>
            <LiveClock />
          </div>

          <button
            onClick={async () => {
              if (!isTauriEnv()) return;
              const win = getCurrentWindow();
              await win.setFullscreen(!(await win.isFullscreen()));
            }}
            title="Fullscreen (F11)"
            className="p-2 rounded-full hover:bg-[var(--oc-elevated)] text-[var(--oc-muted)] hover:text-[var(--oc-text)] transition"
          >
            <Maximize2 className="w-4 h-4" />
          </button>

          <button
            onClick={(e) => {
              const r = e.currentTarget.getBoundingClientRect();
              openSettings({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
            }}
            title={t.settings}
            className="p-2 rounded-full hover:bg-[var(--oc-elevated)] text-[var(--oc-muted)] hover:text-[var(--oc-text)] transition"
          >
            <Settings className="w-4 h-4" />
          </button>

          <button
            onClick={() => setActiveView("terminal")}
            className="flex items-center gap-2 px-4 py-2 rounded-full bg-[var(--oc-accent)] text-[var(--oc-accent-fg)] hover:opacity-90 text-xs font-semibold transition active:scale-[0.98]"
          >
            <span>{t.terminal}</span>
            <span className="font-mono opacity-85">{activePane.symbol}</span>
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 overflow-y-auto px-10 py-10 z-10 flex flex-col">
        <div className="max-w-[1400px] w-full mx-auto my-auto pt-8 pb-4 space-y-12">
          {/* Calm Centered Spotlight Search + Single Dock */}
          <section className="relative z-30 flex flex-col items-center text-center space-y-6">
            <h1 className="oc-enter text-4xl sm:text-5xl font-semibold tracking-tight">
              {t.heroTitle}
            </h1>

            <form onSubmit={handleSearch} className="oc-enter oc-delay-1 relative z-30 w-full max-w-2xl">
              <div className="relative flex items-center bg-[var(--oc-surface)] border border-[var(--oc-border)] focus-within:border-[var(--oc-accent)] focus-within:shadow-[0_12px_36px_rgba(0,0,0,0.28)] rounded-full p-2 shadow-sm transition-all duration-200">
                <Search className="w-5 h-5 text-[var(--oc-muted)] ml-5 shrink-0" />
                <input
                  type="text"
                  spellCheck={false}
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
                  <div className="absolute left-0 right-0 top-[64px] bg-[var(--oc-surface)] border border-[var(--oc-border)] rounded-3xl shadow-[0_24px_64px_rgba(0,0,0,0.85)] z-50 max-h-80 overflow-y-auto p-2 text-left">
                    {searching && searchResults.length === 0 ? (
                      <div className="px-4 py-4 text-xs text-[var(--oc-muted)] flex items-center gap-2">
                        <span className="w-2 h-2 rounded-full bg-[var(--oc-accent)] animate-pulse" />
                        <span>{t.searching}</span>
                      </div>
                    ) : (
                      <div className="space-y-1">
                        {searchResults.map((r, idx) => (
                          <button
                            key={`${r.symbol}-${r.exchange}`}
                            type="button"
                            onClick={() => {
                              openCompanyDashboard(r.symbol, r.name);
                              setQuery("");
                              setSearchResults([]);
                            }}
                            className={`group w-full flex items-center justify-between px-3 py-2.5 rounded-2xl transition ${
                              idx === 0
                                ? "bg-[var(--oc-elevated)]/80 hover:bg-[var(--oc-elevated)]"
                                : "hover:bg-[var(--oc-elevated)]"
                            }`}
                          >
                            <div className="flex items-center gap-3 min-w-0 pr-3">
                              <div className="w-8 h-8 rounded-xl bg-[var(--oc-accent)]/15 text-[var(--oc-accent)] flex items-center justify-center font-bold text-[11px] shrink-0">
                                {r.symbol.slice(0, 2)}
                              </div>
                              <div className="min-w-0">
                                <div className="flex items-center gap-2">
                                  <span className="text-sm font-semibold text-[var(--oc-text)] truncate">
                                    {r.name}
                                  </span>
                                  <span className="text-[11px] font-mono px-2 py-0.5 rounded-full bg-[var(--oc-bg)] border border-[var(--oc-border)] text-[var(--oc-muted)] shrink-0">
                                    {r.symbol}
                                  </span>
                                </div>
                              </div>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <span className="text-[11px] px-2.5 py-1 rounded-full bg-[var(--oc-bg)] text-[var(--oc-muted)]">
                                {r.exchange || r.quote_type}
                              </span>
                              <ArrowRight className="w-3.5 h-3.5 text-[var(--oc-accent)] opacity-0 group-hover:opacity-100 transition" />
                            </div>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
            </form>

            {/* Clean Minimal Action Dock */}
            <div className="oc-enter oc-delay-2 relative z-20 inline-flex flex-wrap items-center justify-center gap-1 p-1.5 rounded-full bg-[var(--oc-surface)] border border-[var(--oc-border)] shadow-sm">
              <button
                onClick={(e) => {
                  const r = e.currentTarget.getBoundingClientRect();
                  openPortfolio({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
                }}
                className="flex items-center gap-2 px-4 py-2 rounded-full hover:bg-[var(--oc-elevated)] text-sm font-medium transition active:scale-[0.97]"
              >
                <Briefcase className="w-4 h-4 text-[var(--oc-accent)]" />
                <span>{t.portfolio}</span>
                {portfolio.length > 0 && (
                  <span className="text-xs font-mono text-[var(--oc-muted)]">
                    {portfolio.length}
                  </span>
                )}
              </button>

              <button
                onClick={openWatchlist}
                className="flex items-center gap-2 px-4 py-2 rounded-full hover:bg-[var(--oc-elevated)] text-sm font-medium transition active:scale-[0.97]"
              >
                <List className="w-4 h-4 text-[var(--oc-accent)]" />
                <span>{t.watchlistTitle}</span>
                <span className="text-xs font-mono text-[var(--oc-muted)]">
                  {watchlist.length}
                </span>
              </button>

              {homeDockMode === "extended" ? (
                <>
                  <button
                    onClick={openWorldMap}
                    className="flex items-center gap-2 px-4 py-2 rounded-full hover:bg-[var(--oc-elevated)] text-sm font-medium transition active:scale-[0.97]"
                  >
                    <Globe className="w-4 h-4 text-[var(--oc-accent)]" />
                    <span>{t.worldMap}</span>
                  </button>

                  <button
                    onClick={openCompare}
                    className="flex items-center gap-2 px-4 py-2 rounded-full hover:bg-[var(--oc-elevated)] text-sm font-medium transition active:scale-[0.97]"
                  >
                    <ArrowLeftRight className="w-4 h-4 text-[var(--oc-accent)]" />
                    <span>
                      {language === "nl"
                        ? "Vergelijken"
                        : language === "de"
                        ? "Vergleichen"
                        : language === "fr"
                        ? "Comparer"
                        : "Compare"}
                    </span>
                  </button>

                  <button
                    onClick={openRadar}
                    className="flex items-center gap-2 px-4 py-2 rounded-full hover:bg-[var(--oc-elevated)] text-sm font-medium transition active:scale-[0.97]"
                  >
                    <Radar className="w-4 h-4 text-[#f59e0b]" />
                    <span>
                      {language === "nl"
                        ? "Marktradar"
                        : language === "de"
                        ? "Marktradar"
                        : "Radar"}
                    </span>
                  </button>

                  <button
                    onClick={() => openToolInTerminal("alerts")}
                    className="flex items-center gap-2 px-4 py-2 rounded-full hover:bg-[var(--oc-elevated)] text-sm font-medium transition active:scale-[0.97]"
                  >
                    <Bell className="w-4 h-4 text-[#089981]" />
                    <span>{t.alerts}</span>
                    {activeAlertsCount > 0 && (
                      <span className="text-xs font-mono text-[var(--oc-muted)]">
                        {activeAlertsCount}
                      </span>
                    )}
                  </button>

                  <button
                    onClick={() => openToolInTerminal("news")}
                    className="flex items-center gap-2 px-4 py-2 rounded-full hover:bg-[var(--oc-elevated)] text-sm font-medium transition active:scale-[0.97]"
                  >
                    <Flame className="w-4 h-4 text-[#f59e0b]" />
                    <span>
                      {sentiment ? `${sentiment.value}/100` : t.sentiment}
                    </span>
                  </button>
                </>
              ) : (
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setShowExploreMenu((v) => !v)}
                    className={`flex items-center gap-2 px-4 py-2 rounded-full text-sm font-medium transition active:scale-[0.97] ${
                      showExploreMenu
                        ? "bg-[var(--oc-elevated)] text-[var(--oc-text)]"
                        : "hover:bg-[var(--oc-elevated)]"
                    }`}
                  >
                    <Compass className="w-4 h-4 text-[#f59e0b]" />
                    <span>
                      {language === "nl"
                        ? "Verkennen"
                        : language === "de"
                        ? "Entdecken"
                        : language === "fr"
                        ? "Explorer"
                        : "Explore"}
                    </span>
                    <ChevronDown
                      className={`w-3.5 h-3.5 text-[var(--oc-muted)] transition-transform duration-200 ${
                        showExploreMenu ? "rotate-180" : ""
                      }`}
                    />
                  </button>

                  {showExploreMenu && (
                    <>
                      <div
                        className="fixed inset-0 z-40"
                        onClick={() => setShowExploreMenu(false)}
                      />
                      <div className="absolute left-1/2 -translate-x-1/2 top-12 w-80 rounded-3xl bg-[var(--oc-surface)] border border-[var(--oc-border)] shadow-[0_24px_64px_rgba(0,0,0,0.85)] z-50 p-2 text-left space-y-1">
                        <button
                          type="button"
                          onClick={() => {
                            setShowExploreMenu(false);
                            openRadar();
                          }}
                          className="group w-full flex items-center gap-3 px-2.5 py-2 rounded-2xl hover:bg-[var(--oc-elevated)] text-left transition"
                        >
                          <div className="w-8 h-8 rounded-xl bg-[#f59e0b]/12 flex items-center justify-center shrink-0">
                            <Radar className="w-4 h-4 text-[#f59e0b]" />
                          </div>
                          <div className="min-w-0 flex-1 text-left">
                            <div className="text-xs font-semibold text-[var(--oc-text)]">
                              {language === "nl"
                                ? "Marktradar & Screener"
                                : language === "de"
                                ? "Marktradar & Screener"
                                : language === "fr"
                                ? "Radar & Screener"
                                : "Market Radar & Screener"}
                            </div>
                            <div className="text-[11px] text-[var(--oc-muted)] truncate">
                              {language === "nl"
                                ? "Stijgers, dalers, heatmap & filters"
                                : language === "de"
                                ? "Gewinner, Verlierer, Heatmap & Filter"
                                : language === "fr"
                                ? "Hausses, baisses, heatmap & filtres"
                                : "Movers, heatmap & live filters"}
                            </div>
                          </div>
                          <ArrowRight className="w-3.5 h-3.5 text-[var(--oc-muted)] opacity-0 group-hover:opacity-100 transition shrink-0" />
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setShowExploreMenu(false);
                            openCompare();
                          }}
                          className="group w-full flex items-center gap-3 px-2.5 py-2 rounded-2xl hover:bg-[var(--oc-elevated)] text-left transition"
                        >
                          <div className="w-8 h-8 rounded-xl bg-[var(--oc-accent)]/12 flex items-center justify-center shrink-0">
                            <ArrowLeftRight className="w-4 h-4 text-[var(--oc-accent)]" />
                          </div>
                          <div className="min-w-0 flex-1 text-left">
                            <div className="text-xs font-semibold text-[var(--oc-text)]">
                              {language === "nl"
                                ? "Side-by-Side Vergelijken"
                                : language === "de"
                                ? "Direktvergleich"
                                : language === "fr"
                                ? "Comparaison côte à côte"
                                : "Side-by-Side Compare"}
                            </div>
                            <div className="text-[11px] text-[var(--oc-muted)] truncate">
                              {language === "nl"
                                ? "2–4 aandelen of indexen naast elkaar"
                                : language === "de"
                                ? "2–4 Aktien oder Indizes vergleichen"
                                : language === "fr"
                                ? "Comparer 2 à 4 actions ou indices"
                                : "Compare 2–4 stocks or indices"}
                            </div>
                          </div>
                          <ArrowRight className="w-3.5 h-3.5 text-[var(--oc-muted)] opacity-0 group-hover:opacity-100 transition shrink-0" />
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setShowExploreMenu(false);
                            openWorldMap();
                          }}
                          className="group w-full flex items-center gap-3 px-2.5 py-2 rounded-2xl hover:bg-[var(--oc-elevated)] text-left transition"
                        >
                          <div className="w-8 h-8 rounded-xl bg-[var(--oc-accent)]/12 flex items-center justify-center shrink-0">
                            <Globe className="w-4 h-4 text-[var(--oc-accent)]" />
                          </div>
                          <div className="min-w-0 flex-1 text-left">
                            <div className="text-xs font-semibold text-[var(--oc-text)]">
                              {t.worldMap}
                            </div>
                            <div className="text-[11px] text-[var(--oc-muted)] truncate">
                              {language === "nl"
                                ? "Landendashboards & wereldindexen"
                                : language === "de"
                                ? "Länder-Dashboards & Weltindizes"
                                : language === "fr"
                                ? "Tableaux par pays & indices"
                                : "Country dashboards & indices"}
                            </div>
                          </div>
                          <ArrowRight className="w-3.5 h-3.5 text-[var(--oc-muted)] opacity-0 group-hover:opacity-100 transition shrink-0" />
                        </button>

                        <div className="h-[1px] bg-[var(--oc-border)] my-1.5 mx-2" />

                        <button
                          type="button"
                          onClick={() => {
                            setShowExploreMenu(false);
                            openToolInTerminal("alerts");
                          }}
                          className="w-full flex items-center justify-between px-2.5 py-2 rounded-2xl hover:bg-[var(--oc-elevated)] text-left transition"
                        >
                          <span className="flex items-center gap-3 text-xs font-medium text-[var(--oc-text)]">
                            <span className="w-7 h-7 rounded-lg bg-[#089981]/12 flex items-center justify-center shrink-0">
                              <Bell className="w-3.5 h-3.5 text-[#089981]" />
                            </span>
                            <span>{t.alerts}</span>
                          </span>
                          {activeAlertsCount > 0 && (
                            <span className="text-[11px] font-mono px-2 py-0.5 rounded-full bg-[var(--oc-elevated)] text-[var(--oc-muted)]">
                              {activeAlertsCount}
                            </span>
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setShowExploreMenu(false);
                            openToolInTerminal("news");
                          }}
                          className="w-full flex items-center justify-between px-2.5 py-2 rounded-2xl hover:bg-[var(--oc-elevated)] text-left transition"
                        >
                          <span className="flex items-center gap-3 text-xs font-medium text-[var(--oc-text)]">
                            <span className="w-7 h-7 rounded-lg bg-[#f59e0b]/12 flex items-center justify-center shrink-0">
                              <Flame className="w-3.5 h-3.5 text-[#f59e0b]" />
                            </span>
                            <span>{t.sentiment}</span>
                          </span>
                          <span className="text-[11px] font-mono px-2 py-0.5 rounded-full bg-[var(--oc-elevated)] text-[var(--oc-muted)]">
                            {sentiment ? `${sentiment.value}/100` : "—"}
                          </span>
                        </button>
                      </div>
                    </>
                  )}
                </div>
              )}

              <div className="w-[1px] h-5 bg-[var(--oc-border)] mx-1" />

              <button
                onClick={openOmniAI}
                className="flex items-center gap-2 px-4 py-2 rounded-full bg-[var(--oc-accent)]/15 hover:bg-[var(--oc-accent)]/25 border border-[var(--oc-accent)]/35 text-[var(--oc-text)] text-sm font-medium transition active:scale-[0.97]"
              >
                <Bot className="w-4 h-4 text-[var(--oc-accent)]" />
                <span>Omni AI</span>
              </button>
            </div>
          </section>

          {/* Balanced Two-Card Grid: Markets & Feed */}
          <section className="relative z-10 grid lg:grid-cols-12 gap-6 items-stretch">
            {/* Clean Unified Markets Card */}
            <div className="oc-enter oc-delay-3 lg:col-span-7 rounded-3xl bg-[var(--oc-surface)] border border-[var(--oc-border)] hover:border-[var(--oc-muted)]/30 p-6 flex flex-col transition-colors duration-200">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                <h2 className="text-sm font-semibold tracking-tight">
                  {t.markets}
                </h2>
                <div className="flex gap-1 p-1 rounded-full bg-[var(--oc-elevated)] border border-[var(--oc-border)]">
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
                      className={`px-3 py-1 rounded-full text-xs transition-all duration-200 active:scale-[0.96] ${
                        activeCategory === c.id
                          ? "bg-[var(--oc-accent)] text-[var(--oc-accent-fg)] font-medium shadow-sm"
                          : "text-[var(--oc-muted)] hover:text-[var(--oc-text)]"
                      }`}
                    >
                      {c.label}
                    </button>
                  ))}
                </div>
              </div>

              {filteredWatchlist.length === 0 ? (
                <div className="flex-1 flex flex-col items-center justify-center py-10 text-center space-y-3">
                  <p className="text-sm text-[var(--oc-muted)] max-w-sm">
                    {t.noFoldersYet}
                  </p>
                  <button
                    onClick={openWatchlist}
                    className="px-5 py-2 rounded-full bg-[var(--oc-accent)] text-[var(--oc-accent-fg)] text-xs font-semibold hover:opacity-90 transition"
                  >
                    {t.watchlistTitle}
                  </button>
                </div>
              ) : (
                <div className="grid sm:grid-cols-2 gap-x-6 divide-y sm:divide-y-0">
                  {filteredWatchlist.map((item) => {
                    const pct = item.changePercent ?? 0;
                    const isUp = pct >= 0;
                    return (
                      <button
                        key={item.symbol}
                        onClick={() => openChartWithSymbol(item.symbol, item.name)}
                        className="group flex items-center justify-between px-3 py-3 rounded-2xl hover:bg-[var(--oc-elevated)] hover:translate-x-0.5 active:scale-[0.99] transition-all duration-150 text-left"
                      >
                        <div>
                          <div className="font-mono font-semibold text-sm">
                            {item.symbol}
                          </div>
                          <div className="text-xs text-[var(--oc-muted)]">
                            {item.name}
                          </div>
                        </div>

                        <div className="text-right font-mono flex items-center gap-3">
                          <div className="text-sm font-medium">
                            {item.price !== undefined
                              ? item.price.toFixed(item.price < 10 ? 4 : 2)
                              : "—"}
                          </div>
                          {item.changePercent !== undefined && (
                            <span
                              className={`min-w-[66px] text-center px-2 py-0.5 rounded-full text-xs ${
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
              )}
            </div>

            {/* Clean Unified News / Macro Card */}
            <div className="oc-enter oc-delay-4 lg:col-span-5 rounded-3xl bg-[var(--oc-surface)] border border-[var(--oc-border)] hover:border-[var(--oc-muted)]/30 p-6 flex flex-col transition-colors duration-200">
              <div className="flex items-center justify-between mb-4">
                <div className="flex gap-1 p-1 rounded-full bg-[var(--oc-elevated)] border border-[var(--oc-border)]">
                  <button
                    onClick={() => setFeedTab("news")}
                    className={`flex items-center gap-1.5 px-3.5 py-1 rounded-full text-xs transition-all duration-200 active:scale-[0.96] ${
                      feedTab === "news"
                        ? "bg-[var(--oc-accent)] text-[var(--oc-accent-fg)] font-medium shadow-sm"
                        : "text-[var(--oc-muted)] hover:text-[var(--oc-text)]"
                    }`}
                  >
                    <Newspaper className="w-3.5 h-3.5" />
                    <span>{t.news}</span>
                  </button>
                  <button
                    onClick={() => setFeedTab("macro")}
                    className={`flex items-center gap-1.5 px-3.5 py-1 rounded-full text-xs transition-all duration-200 active:scale-[0.96] ${
                      feedTab === "macro"
                        ? "bg-[var(--oc-accent)] text-[var(--oc-accent-fg)] font-medium shadow-sm"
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
                <div className="divide-y divide-[var(--oc-border)] flex-1">
                  {news.length === 0 ? (
                    <div className="py-8 text-sm text-[var(--oc-muted)] text-center">
                      {t.loadingNews}
                    </div>
                  ) : (
                    news.map((item, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => openArticleReader(item)}
                        className="w-full text-left group flex items-start justify-between gap-3 py-3.5 first:pt-1 last:pb-1 hover:translate-x-0.5 active:scale-[0.99] transition-all duration-150"
                      >
                        <div>
                          <div className="text-sm leading-snug line-clamp-2 group-hover:text-[var(--oc-accent)] transition-colors duration-150">
                            {item.title}
                          </div>
                          <div className="text-xs text-[var(--oc-muted)] mt-1">
                            {item.source}
                            {item.pub_date ? ` • ${formatNewsTime(item.pub_date, language)}` : ""}
                          </div>
                        </div>
                        <ExternalLink className="w-4 h-4 text-[var(--oc-muted)] shrink-0 mt-0.5 opacity-60 group-hover:opacity-100 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all duration-150" />
                      </button>
                    ))
                  )}
                </div>
              ) : (
                <div className="space-y-3 flex-1 overflow-y-auto max-h-[340px] pr-1">
                  {calendarLoading && calendarEvents.length === 0 ? (
                    <div className="py-4 text-xs text-[var(--oc-muted)] text-center">
                      {language === "nl"
                        ? "Cijfers & dividenddata voor jouw aandelen ophalen..."
                        : "Loading earnings & dividend dates..."}
                    </div>
                  ) : calendarEvents.length > 0 ? (
                    <div className="divide-y divide-[var(--oc-border)]">
                      {calendarEvents.map((ev) => (
                        <button
                          key={`${ev.symbol}-${ev.kind}`}
                          type="button"
                          onClick={() => openCompanyDashboard(ev.symbol, ev.name)}
                          className="w-full flex items-center justify-between py-2.5 text-left hover:translate-x-0.5 transition-all duration-150"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span
                              className={`text-[10px] font-semibold px-2 py-0.5 rounded-full shrink-0 ${
                                ev.kind === "earnings"
                                  ? "bg-[var(--oc-accent)]/15 text-[var(--oc-accent)]"
                                  : "bg-[#089981]/15 text-[#089981]"
                              }`}
                            >
                              {ev.kind === "earnings"
                                ? language === "nl"
                                  ? "Cijfers"
                                  : "Earnings"
                                : "Ex-Div"}
                            </span>
                            <span className="font-mono font-semibold text-xs">
                              {ev.symbol}
                            </span>
                            <span className="text-xs text-[var(--oc-muted)] truncate">
                              {ev.name}
                            </span>
                          </div>
                          <span className="font-mono text-xs text-[var(--oc-text)] shrink-0 ml-2">
                            {ev.daysAway === 0
                              ? language === "nl"
                                ? "Vandaag"
                                : "Today"
                              : language === "nl"
                              ? `Over ${ev.daysAway}d`
                              : `In ${ev.daysAway}d`}{" "}
                            <span className="text-[var(--oc-muted)]">
                              ({ev.shortDate})
                            </span>
                          </span>
                        </button>
                      ))}
                    </div>
                  ) : (
                    <div className="text-xs text-[var(--oc-muted)] py-2">
                      {language === "nl"
                        ? "Geen aankomende cijfers of ex-dividenddatums gevonden voor je portfolio/watchlist."
                        : "No upcoming earnings or ex-dividend dates found for your portfolio/watchlist."}
                    </div>
                  )}

                  <div className="pt-2 border-t border-[var(--oc-border)]">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--oc-muted)] mb-1">
                      Macro
                    </div>
                    <div className="divide-y divide-[var(--oc-border)]">
                      {MACRO_EVENTS.map((ev, i) => (
                        <div
                          key={i}
                          className="flex items-center justify-between py-2 text-xs text-[var(--oc-muted)]"
                        >
                          <span>{ev.title}</span>
                          <span className="font-mono">
                            {ev.region} • {ev.time}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </section>

          {/* Buy-Potentials: Top Omni Score Stocks (Danelfin-style) */}
          <section className="relative z-10 rounded-3xl bg-[var(--oc-surface)] border border-[var(--oc-border)] p-6 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <TrendingUp className="w-4 h-4 text-[#089981]" />
                <h2 className="text-sm font-semibold">
                  {language === "nl" ? "Buy-Potentials" : "Buy-Potentials"}
                </h2>
                <span className="px-2.5 py-0.5 rounded-full bg-[#089981]/12 text-[#089981] text-[11px] font-medium">
                  {language === "nl" ? "Hoogste Omni Scores" : "Top Omni Scores"}
                </span>
              </div>

              <button
                type="button"
                disabled={buyPotentialsBusy}
                onClick={() => loadTopPotentials(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[var(--oc-elevated)] hover:opacity-90 border border-[var(--oc-border)] text-[11px] text-[var(--oc-muted)] hover:text-[var(--oc-text)] transition disabled:opacity-50"
              >
                <RefreshCw
                  className={`w-3 h-3 ${buyPotentialsBusy ? "animate-spin" : ""}`}
                />
                <span>{language === "nl" ? "Ververs" : "Refresh"}</span>
              </button>
            </div>

            {buyPotentials.length === 0 ? (
              <div className="py-6 text-xs text-[var(--oc-muted)] text-center">
                {buyPotentialsBusy
                  ? language === "nl"
                    ? "Markt scannen op hoogste Omni Scores..."
                    : "Scanning market for top Omni Scores..."
                  : language === "nl"
                  ? "Klik op Ververs om de hoogste Omni Scores te laden."
                  : "Click Refresh to load top Omni Scores."}
              </div>
            ) : (
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {buyPotentials.map((item) => {
                  const scoreColor = getOmniScoreColor(item.score);
                  const isUp = item.changePercent >= 0;
                  return (
                    <button
                      key={item.symbol}
                      type="button"
                      onClick={() => openCompanyDashboard(item.symbol, item.name)}
                      className="group p-3.5 rounded-2xl bg-[var(--oc-bg)]/55 hover:bg-[var(--oc-elevated)] border border-[var(--oc-border)]/70 hover:border-[var(--oc-accent)]/40 transition text-left space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono font-semibold text-xs group-hover:text-[var(--oc-accent)] transition">
                              {item.symbol}
                            </span>
                            <span
                              style={{
                                backgroundColor: `${scoreColor}1a`,
                                color: scoreColor,
                              }}
                              className="px-1.5 py-0.5 rounded-md font-mono text-[10px] font-bold leading-none"
                            >
                              {item.score}/10
                            </span>
                            <span
                              style={{ color: scoreColor }}
                              className="text-[10px] font-medium truncate"
                            >
                              {item.ratingLabel}
                            </span>
                          </div>
                          <div className="text-[11px] text-[var(--oc-muted)] truncate mt-0.5">
                            {item.name}
                          </div>
                        </div>

                        <div className="text-right font-mono shrink-0">
                          <div className="text-xs font-semibold">
                            {item.price.toFixed(2)} {item.currency}
                          </div>
                          <div
                            className={`text-[10px] ${
                              isUp ? "text-[#089981]" : "text-[#f23645]"
                            }`}
                          >
                            {isUp ? "+" : ""}
                            {item.changePercent.toFixed(2)}%
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center justify-between text-[10px] font-mono text-[var(--oc-muted)] pt-1 border-t border-[var(--oc-border)]/50">
                        <span className="truncate">{item.topSignal}</span>
                        <span className="shrink-0 ml-2">
                          T:{item.techScore} F:{item.fundScore} S:{item.sentScore}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </main>
    </div>
  );
};
