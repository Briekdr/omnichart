import React, { useEffect, useState } from "react";
import {
  Bell,
  Bot,
  Calendar,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  List,
  Newspaper,
  Plus,
  Send,
  Sparkles,
  Trash2,
} from "lucide-react";
import { RightPanelTab, useTerminalStore } from "../store/useTerminalStore";
import { AssetClass, NewsItem, SentimentData } from "../types/market";
import {
  fetchCompanyFinancials,
  fetchCompanyInsights,
  fetchCompanyOverview,
  fetchNews,
  fetchPersonalCalendarEvents,
  fetchSentiment,
  fetchWatchlistQuotes,
  PersonalCalendarEvent,
  searchSymbols,
  SymbolSearchResult,
} from "../services/marketData";
import { analyzeChartLocally, askExternalAI } from "../utils/aiAnalyzer";
import { formatNewsTime, TRANSLATIONS } from "../utils/i18n";

const ECONOMIC_EVENTS = [
  { time: "14:30", country: "US", event: "CPI Inflatie (MoM / YoY)", impact: "Hoog" },
  { time: "14:30", country: "US", event: "Initial Jobless Claims", impact: "Middel" },
  { time: "20:00", country: "US", event: "FOMC Rente-besluit & Persconferentie", impact: "Hoog" },
  { time: "14:15", country: "EU", event: "ECB Rente-besluit", impact: "Hoog" },
  { time: "14:30", country: "US", event: "Non-Farm Payrolls (NFP)", impact: "Hoog" },
];

interface Props {
  width: number;
}

export const RightSidebar: React.FC<Props> = ({ width }) => {
  const {
    language,
    rightPanelTab,
    setRightPanelTab,
    showRightPanel,
    watchlist,
    portfolio,
    addWatchlistSymbol,
    removeWatchlistSymbol,
    updateWatchlistPrices,
    setActiveSymbol,
    panes,
    activePaneId,
    alerts,
    addAlert,
    removeAlert,
    latestCandlesByPane,
    aiAnalysis,
    setAIAnalysis,
    aiSettings,
    addDrawingToPane,
    openArticleReader,
    openCompanyDashboard,
  } = useTerminalStore();

  const t = TRANSLATIONS[language];
  const activePane = panes.find((p) => p.id === activePaneId) ?? panes[0];

  const [filterClass, setFilterClass] = useState<"all" | AssetClass>("all");
  const [newTicker, setNewTicker] = useState("");
  const [tickerResults, setTickerResults] = useState<SymbolSearchResult[]>([]);
  const [alertPrice, setAlertPrice] = useState("");
  const [alertCond, setAlertCond] = useState<"above" | "below">("above");

  const [news, setNews] = useState<NewsItem[]>([]);
  const [sentiment, setSentiment] = useState<SentimentData | null>(null);
  const [calendarEvents, setCalendarEvents] = useState<PersonalCalendarEvent[]>([]);

  useEffect(() => {
    if (rightPanelTab !== "news") return;
    let active = true;
    fetchPersonalCalendarEvents([...portfolio, ...watchlist], language).then((evs) => {
      if (active) setCalendarEvents(evs.slice(0, 6));
    });
    return () => {
      active = false;
    };
  }, [rightPanelTab, portfolio, watchlist, language]);
  const [newsLoading, setNewsLoading] = useState(false);

  const [chatPrompt, setChatPrompt] = useState("");
  const [chatReply, setChatReply] = useState<string | null>(null);
  const [aiBusy, setAiBusy] = useState(false);

  useEffect(() => {
    const q = newTicker.trim();
    if (q.length < 2) {
      setTickerResults([]);
      return;
    }
    let active = true;
    const t = window.setTimeout(async () => {
      const res = await searchSymbols(q);
      if (active) setTickerResults(res.slice(0, 6));
    }, 220);
    return () => {
      active = false;
      clearTimeout(t);
    };
  }, [newTicker]);

  useEffect(() => {
    let active = true;
    const refresh = async () => {
      const syms = watchlist.map((w) => w.symbol);
      const quotes = await fetchWatchlistQuotes(syms);
      if (active && quotes.length > 0) {
        updateWatchlistPrices(quotes);
      }
    };
    refresh();
    const timer = window.setInterval(refresh, 12000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [watchlist.length, updateWatchlistPrices]);

  useEffect(() => {
    if (rightPanelTab !== "news") return;
    let active = true;
    setNewsLoading(true);
    Promise.all([
      fetchNews().catch(() => []),
      fetchSentiment().catch(() => null),
    ]).then(([n, s]) => {
      if (!active) return;
      setNews(n);
      if (s) setSentiment(s);
      setNewsLoading(false);
    });
    return () => {
      active = false;
    };
  }, [rightPanelTab]);

  if (!showRightPanel) return null;

  const tabs: Array<{ id: RightPanelTab; label: string; icon: React.ReactNode }> = [
    { id: "watchlist", label: t.tabMarkets, icon: <List className="w-3.5 h-3.5" /> },
    { id: "news", label: t.tabNews, icon: <Newspaper className="w-3.5 h-3.5" /> },
    { id: "alerts", label: t.tabAlerts, icon: <Bell className="w-3.5 h-3.5" /> },
    { id: "ai", label: t.tabAI, icon: <Bot className="w-3.5 h-3.5" /> },
  ];

  const handleRunAI = async () => {
    const sym = activePane.symbol;
    const tf = activePane.timeframe;
    const candles = latestCandlesByPane[activePane.id] ?? [];
    const tech = analyzeChartLocally(sym, tf, candles);
    setAIAnalysis(tech);
    setAiBusy(true);
    setChatReply(null);

    try {
      const [overview, insights, financials, tickerNews] = await Promise.all([
        fetchCompanyOverview(sym).catch(() => null),
        fetchCompanyInsights(sym).catch(() => null),
        fetchCompanyFinancials(sym).catch(() => null),
        fetchNews(sym).catch(() => []),
      ]);

      const lastPrice =
        overview?.price || candles[candles.length - 1]?.close || 0;
      const latestEps = financials?.eps_quarterly
        ? [...financials.eps_quarterly].reverse().find((e) => e.actual !== null)
        : null;

      if (aiSettings.provider === "openai-compatible") {
        const researchPrompt = [
          `Voer een grondige, beknopte live analyse uit voor ${sym} (${overview?.name || sym}) op basis van de grafiek (${tf}) en deze actuele data:`,
          `- Koers: ${lastPrice.toFixed(2)} ${overview?.currency || ""} (${overview ? `${overview.change_percent.toFixed(2)}%` : "n/a"} vandaag)`,
          `- Technisch (${tf}): Bias ${tech.bias} (${tech.score}), RSI14=${tech.metrics.rsi14?.toFixed(1) ?? "n/a"}, EMA20=${tech.metrics.ema20?.toFixed(2) ?? "n/a"}, EMA50=${tech.metrics.ema50?.toFixed(2) ?? "n/a"}, Support=${tech.supportLevels.map((n) => n.toFixed(2)).join(", ") || "geen"}, Resistance=${tech.resistanceLevels.map((n) => n.toFixed(2)).join(", ") || "geen"}`,
          insights
            ? `- Waardering & Analisten: MCap=${insights.market_cap ?? "n/a"}, P/E=${insights.trailing_pe?.toFixed(1) ?? "n/a"}, Fwd P/E=${insights.forward_pe?.toFixed(1) ?? "n/a"}, Koersdoel gem.=${insights.target_mean?.toFixed(2) ?? "n/a"} (laag ${insights.target_low?.toFixed(2) ?? "n/a"} - hoog ${insights.target_high?.toFixed(2) ?? "n/a"}), Advies=${insights.recommendation_key} (${insights.strong_buy + insights.buy} Buy / ${insights.hold} Hold / ${insights.sell + insights.strong_sell} Sell)`
            : "",
          latestEps
            ? `- Laatste kwartaal (${latestEps.label}): EPS ${latestEps.actual?.toFixed(2)} vs verwacht ${latestEps.estimate?.toFixed(2) ?? "n/a"}`
            : "",
          insights && insights.insiders.length > 0
            ? `- Recente insider: ${insights.insiders[0].name} (${insights.insiders[0].relation}) ${insights.insiders[0].is_buy ? "Koop" : "Verkoop"} (${insights.insiders[0].date})`
            : "",
          tickerNews.length > 0
            ? `- Nieuws: ${tickerNews.slice(0, 3).map((n) => n.title).join(" | ")}`
            : "",
          `Geef een helder oordeel (kansen, risico's, en concrete niveaus om in de gaten te houden).`,
        ]
          .filter(Boolean)
          .join("\n");

        const answer = await askExternalAI(
          aiSettings,
          researchPrompt,
          sym,
          tf,
          candles
        );
        setChatReply(answer);
      } else {
        const parts: string[] = [];
        if (insights?.target_mean && lastPrice > 0) {
          const upside = ((insights.target_mean - lastPrice) / lastPrice) * 100;
          parts.push(
            `Analisten-koersdoel: ${insights.target_mean.toFixed(2)} ${insights.currency} (${upside >= 0 ? "+" : ""}${upside.toFixed(1)}%)`
          );
        }
        if (insights?.trailing_pe) {
          parts.push(`P/E: ${insights.trailing_pe.toFixed(1)}x`);
        }
        if (latestEps && latestEps.actual !== null) {
          parts.push(
            `Laatste EPS (${latestEps.label}): ${latestEps.actual.toFixed(2)}`
          );
        }
        if (tickerNews.length > 0) {
          parts.push(`Laatste nieuws: "${tickerNews[0].title}"`);
        }
        setChatReply(
          parts.length > 0
            ? parts.join("\n• ")
            : tech.summary
        );
      }
    } catch (err) {
      setChatReply(err instanceof Error ? err.message : "Fout bij AI-research");
    } finally {
      setAiBusy(false);
    }
  };

  const handlePlotSR = () => {
    if (!aiAnalysis) return;
    for (const s of aiAnalysis.supportLevels) {
      addDrawingToPane(activePane.id, {
        id: `ai-sup-${Date.now()}-${s}`,
        tool: "hline",
        points: [{ time: 0, price: s }],
        color: "#089981",
        label: "AI Support",
      });
    }
    for (const r of aiAnalysis.resistanceLevels) {
      addDrawingToPane(activePane.id, {
        id: `ai-res-${Date.now()}-${r}`,
        tool: "hline",
        points: [{ time: 0, price: r }],
        color: "#f23645",
        label: "AI Resistance",
      });
    }
  };

  const handleChatSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatPrompt.trim()) return;
    const candles = latestCandlesByPane[activePane.id] ?? [];
    setAiBusy(true);
    try {
      if (aiSettings.provider === "openai-compatible") {
        const answer = await askExternalAI(
          aiSettings,
          chatPrompt,
          activePane.symbol,
          activePane.timeframe,
          candles
        );
        setChatReply(answer);
      } else {
        const res = analyzeChartLocally(
          activePane.symbol,
          activePane.timeframe,
          candles
        );
        setAIAnalysis(res);
        setChatReply(res.summary);
      }
    } catch (err) {
      setChatReply(
        err instanceof Error ? err.message : "Error"
      );
    } finally {
      setAiBusy(false);
    }
  };

  const filteredWatchlist =
    filterClass === "all"
      ? watchlist
      : watchlist.filter((w) => w.assetClass === filterClass);

  return (
    <aside
      style={{ width }}
      className="rounded-2xl bg-[var(--oc-surface)] border border-[var(--oc-border)] flex flex-col shrink-0 z-20 text-[var(--oc-text)] overflow-hidden"
    >
      {/* Segmented Pill Tab Header */}
      <div className="p-2 border-b border-[var(--oc-border)]">
        <div className="grid grid-cols-4 gap-1 p-1 rounded-full bg-[var(--oc-bg)] border border-[var(--oc-border)]">
          {tabs.map((tab) => {
            const active = rightPanelTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setRightPanelTab(tab.id)}
                className={`flex items-center justify-center gap-1 py-1.5 rounded-full text-xs font-medium transition ${
                  active
                    ? "bg-[var(--oc-accent)] text-[var(--oc-accent-fg)]"
                    : "text-[var(--oc-muted)] hover:text-[var(--oc-text)]"
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Tab Content */}
      <div className="flex-1 overflow-y-auto p-3.5 text-xs">
        {/* WATCHLIST TAB */}
        {rightPanelTab === "watchlist" && (
          <div className="space-y-3">
            <div className="relative">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const q = newTicker.trim();
                  if (!q) return;
                  if (tickerResults.length > 0) {
                    addWatchlistSymbol(tickerResults[0].symbol, tickerResults[0].name);
                  } else {
                    const res = await searchSymbols(q);
                    if (res.length > 0) {
                      addWatchlistSymbol(res[0].symbol, res[0].name);
                    } else {
                      addWatchlistSymbol(q);
                    }
                  }
                  setNewTicker("");
                  setTickerResults([]);
                }}
                className="flex gap-1.5"
              >
                <input
                  type="text"
                  value={newTicker}
                  onChange={(e) => setNewTicker(e.target.value)}
                  placeholder={t.addTickerPlaceholder}
                  className="flex-1 bg-[var(--oc-bg)] border border-[var(--oc-border)] focus:border-[var(--oc-accent)] rounded-full px-3.5 py-1.5 text-[var(--oc-text)] font-mono outline-none"
                />
                <button
                  type="submit"
                  className="px-3 py-1.5 rounded-full bg-[var(--oc-accent)] text-[var(--oc-accent-fg)] hover:opacity-90 transition"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </form>

              {tickerResults.length > 0 && (
                <div className="absolute left-0 right-0 top-10 bg-[var(--oc-surface)] border border-[var(--oc-border)] rounded-2xl shadow-2xl z-50 max-h-56 overflow-y-auto p-1.5 space-y-0.5">
                  {tickerResults.map((r) => (
                    <button
                      key={`${r.symbol}-${r.exchange}`}
                      type="button"
                      onClick={() => {
                        addWatchlistSymbol(r.symbol, r.name);
                        setNewTicker("");
                        setTickerResults([]);
                      }}
                      className="w-full flex items-center justify-between px-3 py-2 rounded-xl hover:bg-[var(--oc-elevated)] text-left transition"
                    >
                      <div className="min-w-0 pr-2">
                        <div className="font-mono font-semibold text-xs">
                          {r.symbol}
                        </div>
                        <div className="text-[11px] text-[var(--oc-muted)] truncate">
                          {r.name}
                        </div>
                      </div>
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-[var(--oc-bg)] text-[var(--oc-muted)] shrink-0">
                        {r.exchange || r.quote_type}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="flex gap-1 flex-wrap">
              {(["all", "crypto", "stocks", "forex", "commodities"] as const).map(
                (cls) => (
                  <button
                    key={cls}
                    onClick={() => setFilterClass(cls)}
                    className={`px-2.5 py-1 rounded-full text-[10px] capitalize transition ${
                      filterClass === cls
                        ? "bg-[var(--oc-accent)] text-[var(--oc-accent-fg)] font-medium"
                        : "bg-[var(--oc-bg)] text-[var(--oc-muted)] hover:text-[var(--oc-text)]"
                    }`}
                  >
                    {cls === "all" ? t.all : cls}
                  </button>
                )
              )}
            </div>

            <div className="space-y-1.5">
              {filteredWatchlist.map((item) => {
                const isSelected = activePane.symbol === item.symbol;
                const pct = item.changePercent ?? 0;
                return (
                  <div
                    key={item.symbol}
                    onClick={() => setActiveSymbol(item.symbol, item.name)}
                    className={`group flex items-center justify-between px-3 py-2.5 rounded-2xl cursor-pointer transition border ${
                      isSelected
                        ? "bg-[var(--oc-elevated)] border-[var(--oc-accent)]"
                        : "bg-[var(--oc-bg)]/60 hover:bg-[var(--oc-elevated)] border-[var(--oc-border)]"
                    }`}
                  >
                    <div>
                      <div className="font-mono font-semibold text-xs">
                        {item.symbol}
                      </div>
                      <div className="text-[11px] text-[var(--oc-muted)]">
                        {item.name}
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <div className="text-right font-mono">
                        <div className="font-medium">
                          {item.price !== undefined
                            ? item.price.toFixed(item.price < 10 ? 4 : 2)
                            : "—"}
                        </div>
                        <div
                          className={`text-[10px] ${
                            pct >= 0 ? "text-[#089981]" : "text-[#f23645]"
                          }`}
                        >
                          {item.changePercent !== undefined
                            ? `${pct >= 0 ? "+" : ""}${pct.toFixed(2)}%`
                            : "—"}
                        </div>
                      </div>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          removeWatchlistSymbol(item.symbol);
                        }}
                        className="opacity-0 group-hover:opacity-100 text-[var(--oc-muted)] hover:text-[#f23645]"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* NEWS & MACRO TAB */}
        {rightPanelTab === "news" && (
          <div className="space-y-4">
            <div className="p-3.5 rounded-2xl bg-[var(--oc-bg)] border border-[var(--oc-border)]">
              <div className="flex items-center justify-between mb-2">
                <span className="text-[11px] font-semibold">
                  {t.fearGreedTitle}
                </span>
                <span className="font-mono font-bold text-sm text-[var(--oc-accent)]">
                  {sentiment ? `${sentiment.value}/100` : "—"}
                </span>
              </div>
              <div className="w-full h-2 bg-[var(--oc-surface)] rounded-full overflow-hidden">
                <div
                  className="h-full transition-all"
                  style={{
                    width: `${sentiment?.value ?? 50}%`,
                    backgroundColor:
                      (sentiment?.value ?? 50) >= 55
                        ? "#089981"
                        : (sentiment?.value ?? 50) <= 45
                        ? "#f23645"
                        : "#eab308",
                  }}
                />
              </div>
              <div className="text-[11px] text-[var(--oc-muted)] mt-1.5">
                {t.sentimentLabel}:{" "}
                <strong className="text-[var(--oc-text)]">
                  {sentiment?.classification ?? t.loading}
                </strong>
              </div>
            </div>

            {calendarEvents.length > 0 && (
              <div>
                <div className="flex items-center gap-1.5 text-[11px] font-semibold mb-2">
                  <Calendar className="w-3.5 h-3.5 text-[#089981]" />
                  <span>
                    {language === "nl"
                      ? "Jouw Cijfers & Dividend"
                      : "Your Earnings & Dividend"}
                  </span>
                </div>
                <div className="space-y-1.5">
                  {calendarEvents.map((ev) => (
                    <button
                      key={`${ev.symbol}-${ev.kind}`}
                      type="button"
                      onClick={() => openCompanyDashboard(ev.symbol, ev.name)}
                      className="w-full flex items-center justify-between p-2.5 rounded-2xl bg-[var(--oc-bg)] hover:bg-[var(--oc-elevated)] border border-[var(--oc-border)] text-left transition"
                    >
                      <div className="min-w-0 pr-2">
                        <div className="font-mono font-semibold text-xs">
                          {ev.symbol}{" "}
                          <span className="font-sans font-normal text-[10px] text-[var(--oc-muted)]">
                            ·{" "}
                            {ev.kind === "earnings"
                              ? language === "nl"
                                ? "Cijfers"
                                : "Earnings"
                              : "Ex-Div"}
                          </span>
                        </div>
                        <div className="text-[10px] text-[var(--oc-muted)] truncate">
                          {ev.name}
                        </div>
                      </div>
                      <span className="font-mono text-[10px] px-2 py-0.5 rounded-full bg-[var(--oc-elevated)] text-[var(--oc-text)] shrink-0">
                        {ev.daysAway === 0
                          ? language === "nl"
                            ? "Vandaag"
                            : "Today"
                          : `${ev.daysAway}d (${ev.shortDate})`}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div>
              <div className="flex items-center gap-1.5 text-[11px] font-semibold mb-2">
                <Calendar className="w-3.5 h-3.5 text-[var(--oc-accent)]" />
                <span>{t.macroCalendar}</span>
              </div>
              <div className="space-y-1.5">
                {ECONOMIC_EVENTS.map((ev, i) => (
                  <div
                    key={i}
                    className="flex items-center justify-between p-2.5 rounded-2xl bg-[var(--oc-bg)] border border-[var(--oc-border)]"
                  >
                    <div>
                      <div className="font-medium">{ev.event}</div>
                      <div className="text-[10px] text-[var(--oc-muted)]">
                        {ev.country} • {ev.time} CET
                      </div>
                    </div>
                    <span
                      className={`text-[10px] px-2 py-0.5 rounded-full font-medium ${
                        ev.impact === "Hoog"
                          ? "bg-[#f23645]/15 text-[#f23645]"
                          : "bg-[#eab308]/15 text-[#eab308]"
                      }`}
                    >
                      {ev.impact}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <div className="text-[11px] font-semibold mb-2">
                {t.liveMarketNews}
              </div>
              {newsLoading ? (
                <div className="text-[var(--oc-muted)] animate-pulse">
                  {t.loadingNews}
                </div>
              ) : (
                <div className="space-y-2">
                  {news.map((n, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => openArticleReader(n)}
                      className="w-full text-left block p-3 rounded-2xl bg-[var(--oc-bg)] hover:bg-[var(--oc-elevated)] border border-[var(--oc-border)] transition"
                    >
                      <div className="font-medium leading-snug flex items-start justify-between gap-2">
                        <span>{n.title}</span>
                        <ExternalLink className="w-3 h-3 shrink-0 mt-0.5 text-[var(--oc-muted)]" />
                      </div>
                      <div className="text-[10px] text-[var(--oc-muted)] mt-1">
                        {n.source}
                        {n.pub_date ? ` • ${formatNewsTime(n.pub_date, language)}` : ""}
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ALERTS TAB */}
        {rightPanelTab === "alerts" && (
          <div className="space-y-3">
            <div className="p-3.5 rounded-2xl bg-[var(--oc-bg)] border border-[var(--oc-border)] space-y-2.5">
              <div className="font-semibold">
                {t.newPriceAlert} ({activePane.symbol})
              </div>
              <div className="space-y-2">
                <div className="grid grid-cols-2 p-1 rounded-full bg-[var(--oc-surface)] border border-[var(--oc-border)] text-xs">
                  <button
                    type="button"
                    onClick={() => setAlertCond("above")}
                    className={`py-1.5 rounded-full font-medium transition ${
                      alertCond === "above"
                        ? "bg-[#089981] text-white font-semibold shadow-sm"
                        : "text-[var(--oc-muted)] hover:text-[var(--oc-text)]"
                    }`}
                  >
                    {t.above}
                  </button>
                  <button
                    type="button"
                    onClick={() => setAlertCond("below")}
                    className={`py-1.5 rounded-full font-medium transition ${
                      alertCond === "below"
                        ? "bg-[#f23645] text-white font-semibold shadow-sm"
                        : "text-[var(--oc-muted)] hover:text-[var(--oc-text)]"
                    }`}
                  >
                    {t.below}
                  </button>
                </div>

                <div className="flex items-center bg-[var(--oc-surface)] border border-[var(--oc-border)] focus-within:border-[var(--oc-accent)] rounded-2xl overflow-hidden">
                  <input
                    type="number"
                    step="any"
                    value={alertPrice}
                    onChange={(e) => setAlertPrice(e.target.value)}
                    placeholder={t.targetPrice}
                    className="flex-1 min-w-0 bg-transparent px-3.5 py-2 text-xs font-mono outline-none"
                  />
                  <div className="flex flex-col border-l border-[var(--oc-border)] bg-[var(--oc-elevated)]">
                    <button
                      type="button"
                      onClick={() => {
                        const cur = parseFloat(alertPrice) || 0;
                        const step = cur >= 100 ? 1 : cur >= 10 ? 0.25 : 0.05;
                        setAlertPrice(String(Number((cur + step).toFixed(4))));
                      }}
                      className="px-2 py-0.5 text-[var(--oc-muted)] hover:text-[var(--oc-text)] hover:bg-[var(--oc-surface)] transition"
                    >
                      <ChevronUp className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const cur = parseFloat(alertPrice) || 0;
                        const step = cur >= 100 ? 1 : cur >= 10 ? 0.25 : 0.05;
                        const next = Math.max(0, cur - step);
                        setAlertPrice(String(Number(next.toFixed(4))));
                      }}
                      className="px-2 py-0.5 text-[var(--oc-muted)] hover:text-[var(--oc-text)] hover:bg-[var(--oc-surface)] border-t border-[var(--oc-border)] transition"
                    >
                      <ChevronDown className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              </div>
              <button
                onClick={() => {
                  const p = parseFloat(alertPrice);
                  if (!isNaN(p) && p > 0) {
                    addAlert(activePane.symbol, alertCond, p);
                    setAlertPrice("");
                  }
                }}
                className="w-full py-2 rounded-full bg-[var(--oc-accent)] text-[var(--oc-accent-fg)] font-medium hover:opacity-90 transition"
              >
                {t.addAlertUnlimited}
              </button>
            </div>

            <div className="space-y-1.5">
              {alerts.length === 0 ? (
                <div className="text-[var(--oc-muted)] text-center py-6">
                  {t.noAlertsYet}
                </div>
              ) : (
                alerts.map((a) => (
                  <div
                    key={a.id}
                    className={`flex items-center justify-between p-3 rounded-2xl border ${
                      a.triggered
                        ? "bg-[#089981]/10 border-[#089981]/40"
                        : "bg-[var(--oc-bg)] border-[var(--oc-border)]"
                    }`}
                  >
                    <div>
                      <div className="font-mono font-semibold">
                        {a.symbol}{" "}
                        <span className="text-[var(--oc-muted)]">
                          {a.condition === "above" ? "≥" : "≤"} {a.targetPrice}
                        </span>
                      </div>
                      <div className="text-[10px] text-[var(--oc-muted)]">
                        {a.triggered ? t.triggered : t.activeLiveCheck}
                      </div>
                    </div>
                    <button
                      onClick={() => removeAlert(a.id)}
                      className="text-[var(--oc-muted)] hover:text-[#f23645]"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* AI ANALYST TAB */}
        {rightPanelTab === "ai" && (
          <div className="space-y-3">
            <button
              onClick={handleRunAI}
              disabled={aiBusy}
              className="w-full flex items-center justify-center gap-2 py-2.5 rounded-full bg-[var(--oc-accent)] text-[var(--oc-accent-fg)] hover:opacity-90 disabled:opacity-60 font-semibold transition shadow"
            >
              <Sparkles className={`w-4 h-4 ${aiBusy ? "animate-spin" : ""}`} />
              <span>
                {aiBusy
                  ? language === "nl"
                    ? `Research uitvoeren voor ${activePane.symbol}...`
                    : `Researching ${activePane.symbol}...`
                  : `${t.analyzeBtn} ${activePane.symbol} (${activePane.timeframe})`}
              </span>
            </button>

            {aiAnalysis && (
              <div className="space-y-2.5 p-3.5 rounded-2xl bg-[var(--oc-bg)] border border-[var(--oc-border)]">
                <div className="flex items-center justify-between">
                  <span className="font-mono font-bold">
                    {aiAnalysis.symbol} ({aiAnalysis.timeframe})
                  </span>
                  <span
                    className={`px-2.5 py-0.5 rounded-full font-semibold ${
                      aiAnalysis.bias === "Bullish"
                        ? "bg-[#089981]/15 text-[#089981]"
                        : aiAnalysis.bias === "Bearish"
                        ? "bg-[#f23645]/15 text-[#f23645]"
                        : "bg-[#eab308]/15 text-[#eab308]"
                    }`}
                  >
                    {aiAnalysis.bias} ({aiAnalysis.score > 0 ? "+" : ""}
                    {aiAnalysis.score})
                  </span>
                </div>

                <p className="leading-relaxed opacity-90">{aiAnalysis.summary}</p>

                <div className="grid grid-cols-2 gap-1.5 text-[11px] font-mono bg-[var(--oc-surface)] p-2.5 rounded-xl border border-[var(--oc-border)]">
                  <div>RSI(14): {aiAnalysis.metrics.rsi14?.toFixed(1) ?? "—"}</div>
                  <div>EMA20: {aiAnalysis.metrics.ema20?.toFixed(2) ?? "—"}</div>
                  <div>EMA50: {aiAnalysis.metrics.ema50?.toFixed(2) ?? "—"}</div>
                  <div>
                    MACD: {aiAnalysis.metrics.macdHist?.toFixed(3) ?? "—"}
                  </div>
                </div>

                {aiAnalysis.patterns.length > 0 && (
                  <div className="space-y-1">
                    <div className="text-[10px] uppercase text-[var(--oc-muted)]">
                      {t.patterns}
                    </div>
                    {aiAnalysis.patterns.map((p, i) => (
                      <div
                        key={i}
                        className="p-2 rounded-xl bg-[var(--oc-surface)] border border-[var(--oc-border)]"
                      >
                        <span
                          className={`font-semibold ${
                            p.signal === "bullish"
                              ? "text-[#089981]"
                              : p.signal === "bearish"
                              ? "text-[#f23645]"
                              : "text-[#eab308]"
                          }`}
                        >
                          {p.name}:
                        </span>{" "}
                        <span>{p.description}</span>
                      </div>
                    ))}
                  </div>
                )}

                {(aiAnalysis.supportLevels.length > 0 ||
                  aiAnalysis.resistanceLevels.length > 0) && (
                  <div className="space-y-1.5 pt-1">
                    <div className="text-[11px] font-mono text-[#089981]">
                      Support:{" "}
                      {aiAnalysis.supportLevels
                        .map((n) => n.toFixed(2))
                        .join(", ") || "—"}
                    </div>
                    <div className="text-[11px] font-mono text-[#f23645]">
                      Resistance:{" "}
                      {aiAnalysis.resistanceLevels
                        .map((n) => n.toFixed(2))
                        .join(", ") || "—"}
                    </div>
                    <button
                      onClick={handlePlotSR}
                      className="w-full py-1.5 rounded-full bg-[var(--oc-elevated)] hover:opacity-90 border border-[var(--oc-border)] text-[11px] font-medium transition"
                    >
                      {t.drawSRLines}
                    </button>
                  </div>
                )}
              </div>
            )}

            <form onSubmit={handleChatSubmit} className="space-y-2 pt-1">
              <div className="text-[11px] text-[var(--oc-muted)]">
                {t.aiModeLabel} (
                {aiSettings.provider === "local" ? "Local" : aiSettings.model})
              </div>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={chatPrompt}
                  onChange={(e) => setChatPrompt(e.target.value)}
                  placeholder={t.askAIPlaceholder}
                  className="flex-1 bg-[var(--oc-bg)] border border-[var(--oc-border)] focus:border-[var(--oc-accent)] rounded-full px-3.5 py-1.5 outline-none"
                />
                <button
                  type="submit"
                  disabled={aiBusy}
                  className="px-3 py-1.5 rounded-full bg-[var(--oc-accent)] text-[var(--oc-accent-fg)] hover:opacity-90 disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5" />
                </button>
              </div>
            </form>

            {chatReply && (
              <div className="p-3.5 rounded-2xl bg-[var(--oc-elevated)] border border-[var(--oc-border)] space-y-1.5 leading-relaxed text-xs">
                {chatReply.split("\n").map((raw, i) => {
                  const line = raw.trim();
                  if (!line) return <div key={i} className="h-1" />;
                  if (/^-{3,}$/.test(line)) {
                    return <hr key={i} className="border-t border-[var(--oc-border)] my-1.5" />;
                  }
                  const h = line.match(/^#{1,6}\s+(.+)$/);
                  if (h) {
                    return (
                      <div key={i} className="font-bold text-[var(--oc-text)] pt-1">
                        {h[1].replace(/\*\*(.*?)\*\*/g, "$1")}
                      </div>
                    );
                  }
                  const clean = line.replace(/\*\*(.*?)\*\*/g, "$1").replace(/\*(.*?)\*/g, "$1");
                  return <div key={i}>{clean}</div>;
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </aside>
  );
};
