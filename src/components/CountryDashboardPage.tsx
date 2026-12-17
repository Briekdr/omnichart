import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Bot,
  Building2,
  CandlestickChart,
  Check,
  ChevronDown,
  ChevronUp,
  Coins,
  ExternalLink,
  Globe,
  GripVertical,
  MapPin,
  Newspaper,
  Pencil,
  Plus,
  RotateCcw,
  TrendingDown,
  TrendingUp,
  Users,
} from "lucide-react";
import {
  ColorType,
  IChartApi,
  UTCTimestamp,
  createChart,
} from "lightweight-charts";
import { useTerminalStore } from "../store/useTerminalStore";
import {
  CompanyOverview,
  CountryDashboardData,
  fetchCandles,
  fetchCeoInfo,
  fetchCompanyOverview,
  fetchCountryDashboard,
  fetchNews,
  fetchWatchlistQuotes,
} from "../services/marketData";
import { MiniSparkline } from "./MiniSparkline";
import { Candle, NewsItem, Timeframe } from "../types/market";
import { analyzeChartLocally } from "../utils/aiAnalyzer";
import { formatNewsTime, translateSector, TRANSLATIONS } from "../utils/i18n";
import { getTheme } from "../utils/themes";

const MINI_TIMEFRAMES: Timeframe[] = ["15m", "1h", "4h", "1d", "1w"];

type CountrySectionId = "chart_stats" | "top_companies" | "ai_news";
const DEFAULT_COUNTRY_ORDER: CountrySectionId[] = [
  "chart_stats",
  "top_companies",
  "ai_news",
];
const COUNTRY_ORDER_KEY = "omnichart_country_section_order";

function loadCountryOrder(): CountrySectionId[] {
  try {
    const raw = localStorage.getItem(COUNTRY_ORDER_KEY);
    if (!raw) return DEFAULT_COUNTRY_ORDER;
    const parsed = JSON.parse(raw);
    if (
      Array.isArray(parsed) &&
      parsed.length === DEFAULT_COUNTRY_ORDER.length &&
      DEFAULT_COUNTRY_ORDER.every((id) => parsed.includes(id))
    ) {
      return parsed as CountrySectionId[];
    }
  } catch {
    // ignore storage errors
  }
  return DEFAULT_COUNTRY_ORDER;
}

function formatMarketCap(val: number | null): string {
  if (val === null || !Number.isFinite(val) || val <= 0) return "—";
  if (val >= 1e12) return `${(val / 1e12).toFixed(2)}T`;
  if (val >= 1e9) return `${(val / 1e9).toFixed(2)}B`;
  if (val >= 1e6) return `${(val / 1e6).toFixed(1)}M`;
  return val.toLocaleString("nl-NL", { maximumFractionDigits: 0 });
}

export const CountryDashboardPage: React.FC = () => {
  const {
    language,
    theme,
    selectedCountry,
    closeCountryDashboard,
    openCompanyDashboard,
    setActiveSymbol,
    setActiveView,
    addWatchlistSymbol,
    openArticleReader,
  } = useTerminalStore();

  const t = TRANSLATIONS[language];
  const isNl = language === "nl";
  const activeTheme = getTheme(theme);

  const isoNumeric = selectedCountry?.isoNumeric ?? "056";
  const fallbackName = selectedCountry?.name ?? "België";
  const indexSymbol = selectedCountry?.indexSymbol ?? "";
  const indexName = selectedCountry?.indexName ?? "";

  const [closing, setClosing] = useState(false);
  const [countryData, setCountryData] = useState<CountryDashboardData | null>(
    null
  );
  const [loadingCountry, setLoadingCountry] = useState(true);
  const [flagError, setFlagError] = useState(false);
  const [indexOverview, setIndexOverview] = useState<CompanyOverview | null>(
    null
  );
  const [timeframe, setTimeframe] = useState<Timeframe>("1d");
  const [candles, setCandles] = useState<Candle[]>([]);
  const [dailyCandles, setDailyCandles] = useState<Candle[]>([]);
  const [news, setNews] = useState<NewsItem[]>([]);
  const [newsLoading, setNewsLoading] = useState(true);
  const [addedWatch, setAddedWatch] = useState(false);
  const [sparklines, setSparklines] = useState<Record<string, number[]>>({});

  const [editMode, setEditMode] = useState(false);
  const [sectionOrder, setSectionOrder] =
    useState<CountrySectionId[]>(loadCountryOrder);
  const [draggingId, setDraggingId] = useState<CountrySectionId | null>(null);
  const [dragOverId, setDragOverId] = useState<CountrySectionId | null>(null);

  const chartContainerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<IChartApi | null>(null);

  const handleClose = () => {
    if (closing) return;
    setClosing(true);
    window.setTimeout(closeCountryDashboard, 350);
  };

  const updateOrder = (next: CountrySectionId[]) => {
    setSectionOrder(next);
    try {
      localStorage.setItem(COUNTRY_ORDER_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const moveSectionBy = (id: CountrySectionId, delta: -1 | 1) => {
    const idx = sectionOrder.indexOf(id);
    const target = idx + delta;
    if (idx < 0 || target < 0 || target >= sectionOrder.length) return;
    const next = [...sectionOrder];
    const [item] = next.splice(idx, 1);
    next.splice(target, 0, item);
    updateOrder(next);
  };

  const handleDragReorder = (
    fromId: CountrySectionId,
    toId: CountrySectionId
  ) => {
    if (fromId === toId) return;
    const fromIdx = sectionOrder.indexOf(fromId);
    const toIdx = sectionOrder.indexOf(toId);
    if (fromIdx < 0 || toIdx < 0) return;
    const next = [...sectionOrder];
    const [item] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, item);
    updateOrder(next);
  };

  // Load real country data + top 10 companies + index overview + news independently (no blocking Promise.all)
  useEffect(() => {
    let active = true;
    setCountryData(null);
    setIndexOverview(null);
    setLoadingCountry(true);
    setFlagError(false);
    setNews([]);
    setNewsLoading(true);

    if (indexSymbol) {
      fetchCompanyOverview(indexSymbol)
        .then((idxOv) => {
          if (active && idxOv) setIndexOverview(idxOv);
        })
        .catch(() => {});

      fetchCandles(indexSymbol, "1d")
        .then((dCandles) => {
          if (active) setDailyCandles(dCandles);
        })
        .catch(() => {});
    } else {
      setDailyCandles([]);
    }

    const baseNewsPromise = indexSymbol
      ? fetchNews(indexSymbol).catch(() => [])
      : Promise.resolve<NewsItem[]>([]);
    baseNewsPromise.then((n) => {
      if (active && n.length > 0) {
        setNews(n.slice(0, 6));
      }
    });

    fetchCountryDashboard(isoNumeric)
      .then(async (cData) => {
        if (!active) return;
        if (cData) {
          setCountryData(cData);
          if (cData.top_companies.length > 0) {
            fetchWatchlistQuotes(cData.top_companies.map((c) => c.symbol))
              .then((quotes) => {
                if (!active) return;
                const spMap: Record<string, number[]> = {};
                for (const q of quotes) {
                  if (q.sparkline) spMap[q.symbol.toUpperCase()] = q.sparkline;
                }
                setSparklines(spMap);
              })
              .catch(() => {});
          }
        }
        setLoadingCountry(false);

        const baseNews = await baseNewsPromise;
        if (!active) return;
        let finalNews = baseNews;
        if (finalNews.length < 3 && cData && cData.top_companies.length > 0) {
          const topTickers = cData.top_companies
            .slice(0, 5)
            .map((c) => c.symbol)
            .join(",");
          const extraNews = await fetchNews(topTickers).catch(() => []);
          if (!active) return;
          const seen = new Set(finalNews.map((item) => item.title));
          finalNews = [
            ...finalNews,
            ...extraNews.filter((item) => !seen.has(item.title)),
          ];
        }
        setNews(finalNews.slice(0, 6));
        setNewsLoading(false);
      })
      .catch(() => {
        if (active) {
          setLoadingCountry(false);
          setNewsLoading(false);
        }
      });

    const timer = window.setInterval(() => {
      if (!indexSymbol) return;
      fetchCompanyOverview(indexSymbol)
        .then((idxOv) => {
          if (active && idxOv) setIndexOverview(idxOv);
        })
        .catch(() => {});
    }, 15000);

    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [isoNumeric, indexSymbol, fallbackName]);

  // If no main index symbol, use top #1 company for chart preview so every country has a live chart
  const chartSymbol =
    indexSymbol || countryData?.top_companies?.[0]?.symbol || "";
  const chartTitle =
    indexName ||
    countryData?.top_companies?.[0]?.name ||
    countryData?.name ||
    fallbackName;

  useEffect(() => {
    if (!chartSymbol) {
      setCandles([]);
      return;
    }
    let active = true;
    fetchCandles(chartSymbol, timeframe)
      .then((c) => {
        if (active) setCandles(c);
      })
      .catch(() => {
        if (active) setCandles([]);
      });
    return () => {
      active = false;
    };
  }, [chartSymbol, timeframe]);

  useEffect(() => {
    const el = chartContainerRef.current;
    if (!el) return;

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
        timeVisible: true,
        fixLeftEdge: true,
        fixRightEdge: true,
      },
      handleScroll: {
        mouseWheel: false,
        pressedMouseMove: true,
      },
      handleScale: {
        mouseWheel: false,
        pinch: false,
        axisPressedMouseMove: false,
      },
      autoSize: true,
    });
    chartRef.current = chart;

    const area = chart.addAreaSeries({
      lineColor: activeTheme.accent,
      topColor: `${activeTheme.accent}44`,
      bottomColor: `${activeTheme.accent}05`,
      lineWidth: 2,
    });

    if (candles.length > 0) {
      area.setData(
        candles.map((c) => ({
          time: c.time as UTCTimestamp,
          value: c.close,
        }))
      );
      chart.timeScale().fitContent();
    }

    return () => {
      chart.remove();
      chartRef.current = null;
    };
  }, [candles, activeTheme]);

  const ai = useMemo(
    () => analyzeChartLocally(chartSymbol || fallbackName, timeframe, candles),
    [chartSymbol, fallbackName, timeframe, candles]
  );

  const perfPeriods = useMemo(() => {
    const items: Array<{ label: string; val: number; isLive?: boolean }> = [];
    if (indexOverview) {
      items.push({
        label: isNl ? "Vandaag" : "Today",
        val: indexOverview.change_percent,
        isLive: true,
      });
    }
    if (dailyCandles.length >= 2) {
      const last =
        indexOverview?.price || dailyCandles[dailyCandles.length - 1].close;
      const calc = (barsAgo: number) => {
        const idx = Math.max(0, dailyCandles.length - 1 - barsAgo);
        const base = dailyCandles[idx]?.close;
        if (!base || base <= 0) return null;
        return ((last - base) / base) * 100;
      };
      const periods = [
        { label: "1W", val: calc(5) },
        { label: "1M", val: calc(21) },
        { label: "3M", val: calc(63) },
        { label: "1Y", val: calc(252) },
      ];
      for (const p of periods) {
        if (p.val !== null) items.push({ label: p.label, val: p.val });
      }
    }
    return items;
  }, [dailyCandles, indexOverview, isNl]);

  const lastCandle = candles[candles.length - 1];
  const displayPrice = indexOverview?.price || lastCandle?.close || 0;
  const displayPct = indexOverview?.change_percent ?? 0;
  const displayDelta =
    indexOverview && indexOverview.previous_close > 0
      ? indexOverview.price - indexOverview.previous_close
      : 0;
  const isUp = displayPct >= 0;

  const week52PosPct = useMemo(() => {
    if (
      !indexOverview?.week52_low ||
      !indexOverview?.week52_high ||
      indexOverview.week52_high <= indexOverview.week52_low ||
      displayPrice <= 0
    ) {
      return null;
    }
    const pct =
      ((displayPrice - indexOverview.week52_low) /
        (indexOverview.week52_high - indexOverview.week52_low)) *
      100;
    return Math.max(0, Math.min(100, pct));
  }, [indexOverview, displayPrice]);

  const displayName =
    fallbackName && fallbackName !== "Unknown"
      ? fallbackName
      : countryData?.name || isoNumeric;
  const topCompanies = countryData?.top_companies ?? [];

  return (
    <div
      className={`fixed inset-0 z-40 h-screen w-screen bg-[var(--oc-bg)] text-[var(--oc-text)] flex flex-col overflow-hidden ${
        closing ? "portfolio-screen-out" : "portfolio-screen-in"
      }`}
    >
      {/* Top Bar */}
      <header className="h-20 px-10 border-b border-[var(--oc-border)] bg-[var(--oc-surface)] flex items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-4 min-w-0">
          <button
            onClick={handleClose}
            className="flex items-center gap-2 px-4 py-2 rounded-full bg-[var(--oc-elevated)] hover:opacity-90 border border-[var(--oc-border)] text-sm font-medium transition-transform active:scale-[0.97] shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{t.back}</span>
          </button>

          <span className="font-mono font-semibold text-sm text-[var(--oc-muted)]">
            {countryData?.alpha2 || isoNumeric}
            {indexSymbol ? ` • ${indexName}` : ""}
          </span>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          {chartSymbol && (
            <button
              onClick={() => {
                addWatchlistSymbol(chartSymbol, chartTitle);
                setAddedWatch(true);
                window.setTimeout(() => setAddedWatch(false), 2000);
              }}
              className="px-4 py-2 rounded-full bg-[var(--oc-elevated)] hover:opacity-90 border border-[var(--oc-border)] text-xs font-medium flex items-center gap-1.5 transition"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{addedWatch ? t.saved : t.addToWatchlist}</span>
            </button>
          )}

          {editMode && (
            <button
              type="button"
              onClick={() => updateOrder(DEFAULT_COUNTRY_ORDER)}
              className="p-2.5 rounded-full bg-[var(--oc-elevated)] hover:opacity-90 border border-[var(--oc-border)] text-[var(--oc-muted)] hover:text-[var(--oc-text)] transition"
              title={isNl ? "Standaard indeling" : "Reset layout"}
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              setEditMode((v) => !v);
              setDraggingId(null);
              setDragOverId(null);
            }}
            className={`px-4 py-2 rounded-full border text-xs font-medium flex items-center gap-1.5 transition active:scale-[0.98] ${
              editMode
                ? "bg-[var(--oc-accent)] text-[var(--oc-accent-fg)] border-transparent font-semibold"
                : "bg-[var(--oc-elevated)] hover:opacity-90 border-[var(--oc-border)] text-[var(--oc-text)]"
            }`}
          >
            {editMode ? (
              <>
                <Check className="w-3.5 h-3.5" />
                <span>{isNl ? "Klaar" : "Done"}</span>
              </>
            ) : (
              <>
                <Pencil className="w-3.5 h-3.5 text-[var(--oc-muted)]" />
                <span>{isNl ? "Indeling" : "Edit"}</span>
              </>
            )}
          </button>

          {chartSymbol && (
            <button
              onClick={() => {
                setActiveSymbol(chartSymbol, chartTitle);
                setActiveView("terminal");
              }}
              className="flex items-center gap-2 px-5 py-2.5 rounded-full bg-[var(--oc-accent)] text-[var(--oc-accent-fg)] hover:opacity-90 text-sm font-semibold transition active:scale-[0.98]"
            >
              <CandlestickChart className="w-4 h-4" />
              <span>{t.openProChart}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          )}
        </div>
      </header>

      {/* Main Scrollable Body */}
      <main className="flex-1 overflow-y-auto px-10 py-8">
        <div className="max-w-[1440px] w-full mx-auto space-y-6">
          {/* Country Identity Banner with Real Flag */}
          <section className="rounded-3xl bg-[var(--oc-surface)] border border-[var(--oc-border)] p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="flex items-center gap-5 min-w-0">
              {countryData?.flag_url && !flagError ? (
                <div className="w-20 h-14 rounded-2xl bg-[var(--oc-bg)] border border-[var(--oc-border)] flex items-center justify-center shrink-0 shadow-md overflow-hidden">
                  <img
                    src={countryData.flag_url}
                    alt={displayName}
                    onError={() => setFlagError(true)}
                    className="w-full h-full object-cover"
                  />
                </div>
              ) : (
                <div className="w-20 h-14 rounded-2xl bg-[var(--oc-accent)] text-[var(--oc-accent-fg)] flex items-center justify-center text-lg font-bold shrink-0 shadow-md">
                  {countryData?.alpha2 || displayName.slice(0, 2).toUpperCase()}
                </div>
              )}

              <div className="min-w-0 space-y-1.5">
                <div className="flex items-center gap-3 flex-wrap">
                  <h1 className="text-2xl sm:text-3xl font-bold tracking-tight truncate">
                    {displayName}
                  </h1>
                  {indexName && (
                    <span className="px-3 py-0.5 rounded-full bg-[var(--oc-accent)]/15 border border-[var(--oc-accent)]/30 text-[var(--oc-accent)] text-xs font-mono font-semibold">
                      {indexName} {indexSymbol ? `(${indexSymbol})` : ""}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2 flex-wrap pt-1">
                  {countryData?.region && (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[var(--oc-bg)] border border-[var(--oc-border)] text-[11px] text-[var(--oc-muted)]">
                      <Globe className="w-3 h-3 text-[var(--oc-accent)]" />
                      <span className="text-[var(--oc-text)] font-medium">
                        {countryData.region}
                      </span>
                    </span>
                  )}
                  {countryData?.capital && (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[var(--oc-bg)] border border-[var(--oc-border)] text-[11px] text-[var(--oc-muted)]">
                      <MapPin className="w-3 h-3 text-[var(--oc-accent)]" />
                      <span>
                        {isNl ? "Hoofdstad:" : "Capital:"}{" "}
                        <span className="text-[var(--oc-text)] font-medium">
                          {countryData.capital}
                        </span>
                      </span>
                    </span>
                  )}
                  {countryData?.population ? (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[var(--oc-bg)] border border-[var(--oc-border)] text-[11px] text-[var(--oc-muted)]">
                      <Users className="w-3 h-3 text-[#089981]" />
                      <span>
                        {isNl ? "Inwoners:" : "Pop:"}{" "}
                        <span className="text-[var(--oc-text)] font-mono font-medium">
                          {(countryData.population / 1_000_000).toFixed(1)}M
                        </span>
                      </span>
                    </span>
                  ) : null}
                  {countryData?.currency_code && (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[var(--oc-bg)] border border-[var(--oc-border)] text-[11px] text-[var(--oc-muted)]">
                      <Coins className="w-3 h-3 text-[#f59e0b]" />
                      <span className="font-mono text-[var(--oc-text)] font-medium">
                        {countryData.currency_code}
                      </span>
                      {countryData.currency_name && (
                        <span className="hidden sm:inline">
                          ({countryData.currency_name})
                        </span>
                      )}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={async () => {
                      const wikiQuery = countryData?.name || displayName;
                      const info = await fetchCeoInfo(wikiQuery);
                      if (info.url) {
                        openArticleReader({
                          title: `${displayName} — Wikipedia`,
                          link: info.url,
                          source: "Wikipedia",
                        });
                      }
                    }}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[var(--oc-elevated)] hover:border-[var(--oc-accent)] border border-[var(--oc-border)] text-[11px] text-[var(--oc-text)] transition cursor-pointer"
                  >
                    <span>Wikipedia</span>
                    <ExternalLink className="w-2.5 h-2.5 text-[var(--oc-muted)]" />
                  </button>
                </div>
              </div>
            </div>

            {/* Unified Live Performance Strip (Today + Sparkline + 1W/1M/3M/1Y) */}
            {(indexOverview || perfPeriods.filter((p) => !p.isLive).length > 0) && (
              <div className="rounded-2xl bg-[var(--oc-elevated)] border border-[var(--oc-border)] overflow-hidden flex flex-col sm:flex-row items-stretch shrink-0">
                {indexOverview && (
                  <div
                    className="px-5 py-3 flex items-center gap-4 min-w-[245px]"
                    style={{
                      backgroundImage: isUp
                        ? "linear-gradient(135deg, rgba(8, 153, 129, 0.14), transparent 75%)"
                        : "linear-gradient(135deg, rgba(242, 54, 69, 0.14), transparent 75%)",
                    }}
                  >
                    <div className="space-y-0.5">
                      <div className="text-[11px] font-medium text-[var(--oc-muted)] flex items-center gap-1.5">
                        <span
                          className={`w-2 h-2 rounded-full animate-pulse ${
                            isUp ? "bg-[#089981]" : "bg-[#f23645]"
                          }`}
                        />
                        <span>{isNl ? "Vandaag" : "Today"}</span>
                      </div>
                      <div
                        className={`text-xl font-mono font-bold tracking-tight leading-none ${
                          isUp ? "text-[#089981]" : "text-[#f23645]"
                        }`}
                      >
                        {isUp ? "+" : ""}
                        {displayPct.toFixed(2)}%
                      </div>
                      {indexOverview.previous_close > 0 && (
                        <div className="text-[11px] font-mono text-[var(--oc-muted)]">
                          {displayDelta >= 0 ? "+" : ""}
                          {displayDelta.toFixed(2)} {indexOverview.currency}
                        </div>
                      )}
                    </div>

                    <div className="ml-auto shrink-0">
                      <MiniSparkline
                        data={candles.slice(-24).map((c) => c.close)}
                        positive={isUp}
                        width={68}
                        height={28}
                      />
                    </div>
                  </div>
                )}

                {perfPeriods.filter((p) => !p.isLive).length > 0 && (
                  <div
                    className={`flex items-center divide-x divide-[var(--oc-border)] ${
                      indexOverview
                        ? "border-t sm:border-t-0 sm:border-l border-[var(--oc-border)]"
                        : ""
                    }`}
                  >
                    {perfPeriods
                      .filter((p) => !p.isLive)
                      .map((p) => {
                        const pos = p.val >= 0;
                        return (
                          <div
                            key={p.label}
                            className="px-3.5 py-3 text-center min-w-[66px] flex flex-col justify-center"
                          >
                            <div className="text-[10px] text-[var(--oc-muted)] font-mono">
                              {p.label}
                            </div>
                            <div
                              className={`text-xs font-mono font-semibold mt-0.5 ${
                                pos ? "text-[#089981]" : "text-[#f23645]"
                              }`}
                            >
                              {pos ? "+" : ""}
                              {p.val.toFixed(1)}%
                            </div>
                          </div>
                        );
                      })}
                  </div>
                )}
              </div>
            )}
          </section>

          {/* Reorderable Sections */}
          {sectionOrder.map((secId, secIdx) => {
            const sectionTitles: Record<CountrySectionId, string> = {
              chart_stats: isNl
                ? `Hoofdindex (${chartTitle})`
                : `Main Index (${chartTitle})`,
              top_companies: isNl
                ? "Top 10 Grootste Bedrijven"
                : "Top 10 Largest Companies",
              ai_news: isNl
                ? "AI Technische Analyse & Nieuws"
                : "AI Technical Analysis & News",
            };

            let content: React.ReactNode = null;

            if (secId === "chart_stats") {
              content = (
                <div className="grid lg:grid-cols-12 gap-6">
                  {/* Index Chart */}
                  <div className="lg:col-span-8 rounded-3xl bg-[var(--oc-surface)] border border-[var(--oc-border)] p-6 flex flex-col gap-4">
                    <div className="flex flex-wrap items-center justify-between gap-4">
                      <div className="flex items-baseline gap-3 flex-wrap">
                        <span className="text-sm font-semibold text-[var(--oc-muted)] mr-1">
                          {chartTitle}
                        </span>
                        <span className="text-4xl font-mono font-bold">
                          {displayPrice > 0
                            ? displayPrice.toLocaleString("nl-NL", {
                                minimumFractionDigits: 2,
                                maximumFractionDigits: 2,
                              })
                            : "—"}
                        </span>
                        {indexOverview?.currency && (
                          <span className="text-sm text-[var(--oc-muted)] font-mono">
                            {indexOverview.currency}
                          </span>
                        )}
                        {(() => {
                          const showChartRange = timeframe !== "1d" && candles.length >= 2 && candles[0].close > 0 && displayPrice > 0;
                          const badgeDelta = showChartRange ? displayPrice - candles[0].close : displayDelta;
                          const badgePct = showChartRange ? ((displayPrice - candles[0].close) / candles[0].close) * 100 : displayPct;
                          const badgeUp = badgePct >= 0;
                          const hasDelta = showChartRange || (indexOverview && indexOverview.previous_close > 0);
                          return (
                            <span
                              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-sm font-mono font-semibold ${
                                badgeUp
                                  ? "bg-[#089981]/15 text-[#089981]"
                                  : "bg-[#f23645]/15 text-[#f23645]"
                              }`}
                            >
                              {badgeUp ? (
                                <TrendingUp className="w-4 h-4" />
                              ) : (
                                <TrendingDown className="w-4 h-4" />
                              )}
                              <span>
                                {hasDelta
                                  ? `${badgeDelta >= 0 ? "+" : ""}${badgeDelta.toFixed(2)} (${
                                      badgeUp ? "+" : ""
                                    }${badgePct.toFixed(2)}%)`
                                  : `${badgeUp ? "+" : ""}${badgePct.toFixed(2)}%`}
                              </span>
                              <span className="text-[11px] font-sans font-medium opacity-80">
                                {showChartRange
                                  ? timeframe
                                  : isNl
                                  ? "vandaag"
                                  : "today"}
                              </span>
                            </span>
                          );
                        })()}
                      </div>

                      <div className="flex gap-1 p-1 rounded-full bg-[var(--oc-bg)] border border-[var(--oc-border)]">
                        {MINI_TIMEFRAMES.map((tf) => (
                          <button
                            key={tf}
                            onClick={() => setTimeframe(tf)}
                            className={`px-3 py-1 rounded-full text-xs font-mono transition ${
                              timeframe === tf
                                ? "bg-[var(--oc-accent)] text-[var(--oc-accent-fg)] font-semibold"
                                : "text-[var(--oc-muted)] hover:text-[var(--oc-text)]"
                            }`}
                          >
                            {tf}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div
                      ref={chartContainerRef}
                      className="w-full h-[310px] rounded-2xl overflow-hidden"
                    />
                  </div>

                  {/* Right Column: Country Profile + Index Stats */}
                  <div className="lg:col-span-4 space-y-6 flex flex-col">
                    {(loadingCountry ||
                      countryData?.capital ||
                      countryData?.population ||
                      countryData?.region) && (
                      <div className="rounded-3xl bg-[var(--oc-surface)] border border-[var(--oc-border)] p-6 space-y-3">
                        <div className="flex items-center gap-2 text-sm font-semibold">
                          <Globe className="w-4 h-4 text-[var(--oc-accent)]" />
                          <span>
                            {displayName} • {isNl ? "Landinfo" : "Country Info"}
                          </span>
                        </div>

                        {loadingCountry ? (
                          <div className="grid grid-cols-2 gap-3">
                            {Array.from({ length: 4 }).map((_, i) => (
                              <div
                                key={i}
                                className="h-14 rounded-2xl bg-[var(--oc-bg)] border border-[var(--oc-border)] animate-pulse"
                              />
                            ))}
                          </div>
                        ) : (
                          <div className="grid grid-cols-2 gap-3 text-xs">
                            <div className="p-3 rounded-2xl bg-[var(--oc-bg)] border border-[var(--oc-border)]">
                              <div className="text-[11px] text-[var(--oc-muted)]">
                                {isNl ? "Hoofdstad" : "Capital"}
                              </div>
                              <div className="font-semibold mt-0.5 truncate">
                                {countryData?.capital || "—"}
                              </div>
                            </div>

                            <div className="p-3 rounded-2xl bg-[var(--oc-bg)] border border-[var(--oc-border)]">
                              <div className="text-[11px] text-[var(--oc-muted)]">
                                {isNl ? "Bevolking" : "Population"}
                              </div>
                              <div className="font-mono font-semibold mt-0.5">
                                {countryData?.population
                                  ? `${(countryData.population / 1_000_000).toFixed(2)}M`
                                  : "—"}
                              </div>
                            </div>

                            <div className="p-3 rounded-2xl bg-[var(--oc-bg)] border border-[var(--oc-border)]">
                              <div className="text-[11px] text-[var(--oc-muted)]">
                                {isNl ? "Regio" : "Region"}
                              </div>
                              <div className="font-semibold mt-0.5 truncate">
                                {countryData?.region || "—"}
                              </div>
                            </div>

                            <div className="p-3 rounded-2xl bg-[var(--oc-bg)] border border-[var(--oc-border)]">
                              <div className="text-[11px] text-[var(--oc-muted)]">
                                {isNl ? "Valuta" : "Currency"}
                              </div>
                              <div className="font-mono font-semibold mt-0.5">
                                {countryData?.currency_code ||
                                  indexOverview?.currency ||
                                  "—"}
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    <div className="flex-1 rounded-3xl bg-[var(--oc-surface)] border border-[var(--oc-border)] p-6 space-y-3">
                      <div className="flex items-center gap-2 text-sm font-semibold">
                        <CandlestickChart className="w-4 h-4 text-[var(--oc-accent)]" />
                        <span>
                          {chartTitle} • {isNl ? "Overzicht" : "Overview"}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div className="p-3.5 rounded-2xl bg-[var(--oc-bg)] border border-[var(--oc-border)]">
                          <div className="text-[11px] text-[var(--oc-muted)]">
                            {t.prevClose}
                          </div>
                          <div className="text-base font-mono font-semibold mt-1">
                            {indexOverview?.previous_close
                              ? indexOverview.previous_close.toFixed(2)
                              : "—"}
                          </div>
                        </div>

                        <div className="p-3.5 rounded-2xl bg-[var(--oc-bg)] border border-[var(--oc-border)]">
                          <div className="text-[11px] text-[var(--oc-muted)]">
                            {isNl ? "Top bedrijven" : "Top Equities"}
                          </div>
                          <div className="text-base font-mono font-semibold mt-1">
                            {topCompanies.length > 0
                              ? `${topCompanies.length}`
                              : "—"}
                          </div>
                        </div>
                      </div>

                      <div className="p-3.5 rounded-2xl bg-[var(--oc-bg)] border border-[var(--oc-border)] flex justify-between text-xs">
                        <span className="text-[var(--oc-muted)]">
                          {t.dayRange}
                        </span>
                        <span className="font-mono">
                          {indexOverview?.day_low != null &&
                          indexOverview?.day_high != null
                            ? `${indexOverview.day_low.toFixed(2)} — ${indexOverview.day_high.toFixed(2)}`
                            : "—"}
                        </span>
                      </div>

                      <div className="p-3.5 rounded-2xl bg-[var(--oc-bg)] border border-[var(--oc-border)] space-y-2">
                        <div className="flex justify-between text-xs">
                          <span className="text-[var(--oc-muted)]">
                            {t.week52Range}
                          </span>
                          <span className="font-mono">
                            {indexOverview?.week52_low != null &&
                            indexOverview?.week52_high != null
                              ? `${indexOverview.week52_low.toFixed(2)} — ${indexOverview.week52_high.toFixed(2)}`
                              : "—"}
                          </span>
                        </div>
                        {week52PosPct !== null && (
                          <div className="w-full h-2 rounded-full bg-[var(--oc-surface)] relative overflow-hidden">
                            <div
                              className="h-full rounded-full bg-[var(--oc-accent)]"
                              style={{ width: `${week52PosPct}%` }}
                            />
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            } else if (secId === "top_companies") {
              content = (
                <div className="rounded-3xl bg-[var(--oc-surface)] border border-[var(--oc-border)] p-6 space-y-4">
                  <div className="flex items-center justify-between gap-3 flex-wrap">
                    <div className="flex items-center gap-2">
                      <Building2 className="w-4 h-4 text-[var(--oc-accent)]" />
                      <h2 className="text-sm font-semibold">
                        {isNl
                          ? `Top 10 Grootste Bedrijven in ${displayName}`
                          : `Top 10 Largest Companies in ${displayName}`}
                      </h2>
                    </div>
                    <span className="text-xs text-[var(--oc-muted)]">
                      {isNl
                        ? "Live gesorteerd op marktkapitalisatie • Klik om dashboard te openen"
                        : "Live sorted by Market Cap • Click to open dashboard"}
                    </span>
                  </div>

                  {loadingCountry ? (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {Array.from({ length: 6 }).map((_, idx) => (
                        <div
                          key={idx}
                          className="h-16 rounded-2xl bg-[var(--oc-bg)] border border-[var(--oc-border)] animate-pulse"
                        />
                      ))}
                    </div>
                  ) : topCompanies.length === 0 ? (
                    <div className="py-8 text-center text-sm text-[var(--oc-muted)]">
                      {isNl
                        ? "Geen beursgenoteerde bedrijven gevonden voor dit land."
                        : "No listed equities found for this country."}
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {topCompanies.map((c, idx) => {
                        const pos = c.change_percent >= 0;
                        return (
                          <button
                            key={c.symbol}
                            type="button"
                            onClick={() => openCompanyDashboard(c.symbol, c.name)}
                            className="group flex items-center justify-between gap-4 p-4 rounded-2xl bg-[var(--oc-bg)] border border-[var(--oc-border)] hover:border-[var(--oc-accent)]/60 text-left transition"
                          >
                            <div className="flex items-center gap-3.5 min-w-0">
                              <span className="w-7 h-7 rounded-xl bg-[var(--oc-surface)] border border-[var(--oc-border)] flex items-center justify-center text-xs font-mono font-semibold text-[var(--oc-muted)] shrink-0">
                                {idx + 1}
                              </span>
                              <div className="min-w-0">
                                <div className="flex items-center gap-2">
                                  <span className="font-semibold text-sm truncate group-hover:text-[var(--oc-accent)] transition">
                                    {c.name}
                                  </span>
                                  <span className="px-2 py-0.5 rounded-full bg-[var(--oc-surface)] border border-[var(--oc-border)] text-[10px] font-mono text-[var(--oc-muted)] shrink-0">
                                    {c.symbol}
                                  </span>
                                </div>
                                <div className="text-[11px] text-[var(--oc-muted)] mt-0.5 flex items-center gap-2 truncate">
                                  <span>
                                    MCap: {formatMarketCap(c.market_cap)}{" "}
                                    {c.currency}
                                  </span>
                                  {c.sector && (
                                    <>
                                      <span>•</span>
                                      <span className="truncate">
                                        {translateSector(c.sector, language)}
                                      </span>
                                    </>
                                  )}
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center gap-3 shrink-0">
                              <div className="hidden sm:flex items-center">
                                <MiniSparkline
                                  data={sparklines[c.symbol.toUpperCase()]}
                                  positive={pos}
                                  width={58}
                                  height={20}
                                />
                              </div>
                              <div className="text-right">
                                <div className="text-sm font-mono font-semibold">
                                  {c.price > 0 ? c.price.toFixed(2) : "—"}{" "}
                                  <span className="text-[10px] text-[var(--oc-muted)]">
                                    {c.currency}
                                  </span>
                                </div>
                                <div
                                  className={`text-xs font-mono font-semibold ${
                                    pos ? "text-[#089981]" : "text-[#f23645]"
                                  }`}
                                >
                                  {pos ? "+" : ""}
                                  {c.change_percent.toFixed(2)}%
                                </div>
                              </div>
                              <ArrowRight className="w-4 h-4 text-[var(--oc-muted)] opacity-50 group-hover:opacity-100 group-hover:translate-x-0.5 transition" />
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            } else if (secId === "ai_news") {
              content = (
                <div className="grid lg:grid-cols-12 gap-6">
                  {/* AI Technical Snapshot */}
                  <div className="lg:col-span-6 rounded-3xl bg-[var(--oc-surface)] border border-[var(--oc-border)] p-6 space-y-4">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Bot className="w-4 h-4 text-[var(--oc-accent)]" />
                        <h2 className="text-sm font-semibold">
                          {t.technicalSnapshot} ({chartTitle})
                        </h2>
                      </div>
                      <span
                        className={`px-3 py-1 rounded-full text-xs font-semibold ${
                          ai.bias === "Bullish"
                            ? "bg-[#089981]/15 text-[#089981]"
                            : ai.bias === "Bearish"
                            ? "bg-[#f23645]/15 text-[#f23645]"
                            : "bg-[#eab308]/15 text-[#eab308]"
                        }`}
                      >
                        {ai.bias} ({ai.score > 0 ? "+" : ""}
                        {ai.score})
                      </span>
                    </div>

                    <p className="text-sm text-[var(--oc-muted)] leading-relaxed">
                      {ai.summary}
                    </p>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs font-mono">
                      <div className="p-3 rounded-2xl bg-[var(--oc-bg)] border border-[var(--oc-border)]">
                        <div className="text-[var(--oc-muted)]">RSI(14)</div>
                        <div className="font-semibold mt-0.5">
                          {ai.metrics.rsi14?.toFixed(1) ?? "—"}
                        </div>
                      </div>
                      <div className="p-3 rounded-2xl bg-[var(--oc-bg)] border border-[var(--oc-border)]">
                        <div className="text-[var(--oc-muted)]">EMA20</div>
                        <div className="font-semibold mt-0.5">
                          {ai.metrics.ema20?.toFixed(2) ?? "—"}
                        </div>
                      </div>
                      <div className="p-3 rounded-2xl bg-[var(--oc-bg)] border border-[var(--oc-border)]">
                        <div className="text-[var(--oc-muted)]">Support</div>
                        <div className="font-semibold mt-0.5 text-[#089981]">
                          {ai.supportLevels[0]?.toFixed(2) ?? "—"}
                        </div>
                      </div>
                      <div className="p-3 rounded-2xl bg-[var(--oc-bg)] border border-[var(--oc-border)]">
                        <div className="text-[var(--oc-muted)]">Resistance</div>
                        <div className="font-semibold mt-0.5 text-[#f23645]">
                          {ai.resistanceLevels[0]?.toFixed(2) ?? "—"}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Country / Index News */}
                  <div className="lg:col-span-6 rounded-3xl bg-[var(--oc-surface)] border border-[var(--oc-border)] p-6 space-y-4">
                    <div className="flex items-center gap-2">
                      <Newspaper className="w-4 h-4 text-[var(--oc-accent)]" />
                      <h2 className="text-sm font-semibold">
                        {isNl ? "Marktnieuws" : "Market News"} ({displayName})
                      </h2>
                    </div>

                    <div className="divide-y divide-[var(--oc-border)]">
                      {newsLoading ? (
                        <div className="py-6 text-sm text-[var(--oc-muted)] text-center">
                          {t.loadingNews}
                        </div>
                      ) : news.length === 0 ? (
                        <div className="py-6 text-sm text-[var(--oc-muted)] text-center">
                          {isNl
                            ? "Geen recent marktnieuws gevonden."
                            : "No recent market news found."}
                        </div>
                      ) : (
                        news.map((item, idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => openArticleReader(item)}
                            className="w-full text-left group flex items-start justify-between gap-3 py-3 first:pt-1 last:pb-1 hover:opacity-85 transition"
                          >
                            <div>
                              <div className="text-sm leading-snug line-clamp-2">
                                {item.title}
                              </div>
                              <div className="text-xs text-[var(--oc-muted)] mt-1">
                                {item.source}
                                {item.pub_date
                                  ? ` • ${formatNewsTime(item.pub_date, language)}`
                                  : ""}
                              </div>
                            </div>
                            <ExternalLink className="w-4 h-4 text-[var(--oc-muted)] shrink-0 mt-0.5 opacity-60 group-hover:opacity-100" />
                          </button>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              );
            }

            const isDragging = draggingId === secId;
            const isDragOver = dragOverId === secId && draggingId !== secId;

            return (
              <div
                key={secId}
                draggable={editMode}
                onDragStart={(e) => {
                  if (!editMode) return;
                  setDraggingId(secId);
                  e.dataTransfer.effectAllowed = "move";
                  e.dataTransfer.setData("text/plain", secId);
                }}
                onDragOver={(e) => {
                  if (!editMode) return;
                  e.preventDefault();
                  e.dataTransfer.dropEffect = "move";
                  if (dragOverId !== secId) setDragOverId(secId);
                  if (draggingId && draggingId !== secId) {
                    handleDragReorder(draggingId, secId);
                  }
                }}
                onDrop={(e) => {
                  if (!editMode) return;
                  e.preventDefault();
                  setDraggingId(null);
                  setDragOverId(null);
                }}
                onDragEnd={() => {
                  if (!editMode) return;
                  setDraggingId(null);
                  setDragOverId(null);
                }}
                className={
                  editMode
                    ? `rounded-[28px] border border-dashed p-3 space-y-3 transition-all duration-150 cursor-grab active:cursor-grabbing ${
                        isDragging
                          ? "opacity-50 scale-[0.99] border-[var(--oc-accent)] bg-[var(--oc-accent)]/10"
                          : isDragOver
                          ? "border-[var(--oc-accent)] bg-[var(--oc-accent)]/[0.06] ring-2 ring-[var(--oc-accent)]/40"
                          : "border-[var(--oc-accent)]/45 bg-[var(--oc-accent)]/[0.02]"
                      }`
                    : ""
                }
              >
                {editMode && (
                  <div className="flex items-center justify-between px-2">
                    <div className="flex items-center gap-2 text-xs font-medium text-[var(--oc-text)]">
                      <GripVertical className="w-4 h-4 text-[var(--oc-accent)]" />
                      <span>{sectionTitles[secId]}</span>
                      <span className="text-[11px] text-[var(--oc-muted)] hidden sm:inline">
                        •{" "}
                        {isNl ? "Sleep om te verplaatsen" : "Drag to reorder"}
                      </span>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={secIdx === 0}
                        onClick={() => moveSectionBy(secId, -1)}
                        className="p-1.5 rounded-full bg-[var(--oc-surface)] border border-[var(--oc-border)] text-[var(--oc-muted)] hover:text-[var(--oc-text)] disabled:opacity-30 transition"
                        title={isNl ? "Omhoog" : "Move up"}
                      >
                        <ChevronUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={secIdx === sectionOrder.length - 1}
                        onClick={() => moveSectionBy(secId, 1)}
                        className="p-1.5 rounded-full bg-[var(--oc-surface)] border border-[var(--oc-border)] text-[var(--oc-muted)] hover:text-[var(--oc-text)] disabled:opacity-30 transition"
                        title={isNl ? "Omlaag" : "Move down"}
                      >
                        <ChevronDown className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                )}

                {content}
              </div>
            );
          })}
        </div>
      </main>
    </div>
  );
};
