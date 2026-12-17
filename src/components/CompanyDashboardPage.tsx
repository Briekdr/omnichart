import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Bell,
  Bot,
  Building2,
  Calendar,
  CandlestickChart,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Coins,
  ExternalLink,
  Globe,
  GripVertical,
  MapPin,
  Newspaper,
  Pencil,
  Plus,
  RotateCcw,
  ShieldAlert,
  TrendingDown,
  TrendingUp,
  User,
  X,
} from "lucide-react";
import { MiniSparkline } from "./MiniSparkline";
import {
  ColorType,
  IChartApi,
  UTCTimestamp,
  createChart,
} from "lightweight-charts";
import { useTerminalStore } from "../store/useTerminalStore";
import {
  CeoInfo,
  CompanyFinancials,
  CompanyInsights,
  CompanyOverview,
  fetchCandles,
  fetchCeoInfo,
  fetchCompanyFinancials,
  fetchCompanyInsights,
  fetchCompanyOverview,
  fetchNews,
  openExternalUrl,
} from "../services/marketData";
import { CompanyFinancialsSection } from "./CompanyFinancialsSection";
import {
  CompanyInsidersSection,
  CompanyValuationSection,
} from "./CompanyInsightsSection";
import { Candle, NewsItem, Timeframe } from "../types/market";
import { analyzeChartLocally } from "../utils/aiAnalyzer";
import {
  computeOmniScore,
  getBenchmarkForSymbol,
  getOmniScoreColor,
} from "../utils/omniScore";
import { getMarketHoursInfo } from "../utils/marketHours";
import { formatNewsTime, translateSector, TRANSLATIONS } from "../utils/i18n";
import { getTheme } from "../utils/themes";

const MINI_TIMEFRAMES: Timeframe[] = ["15m", "1h", "4h", "1d", "1w"];

type DashboardSectionId =
  | "chart_stats"
  | "valuation_analyst"
  | "ai_news"
  | "financials"
  | "holders_insiders";
const DEFAULT_SECTION_ORDER: DashboardSectionId[] = [
  "chart_stats",
  "valuation_analyst",
  "ai_news",
  "financials",
  "holders_insiders",
];
const SECTION_ORDER_KEY = "omnichart_company_section_order";

function loadSectionOrder(): DashboardSectionId[] {
  try {
    const raw = localStorage.getItem(SECTION_ORDER_KEY);
    if (!raw) return DEFAULT_SECTION_ORDER;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      const valid = parsed.filter((id): id is DashboardSectionId =>
        DEFAULT_SECTION_ORDER.includes(id as DashboardSectionId)
      );
      const missing = DEFAULT_SECTION_ORDER.filter((id) => !valid.includes(id));
      const merged = [...valid, ...missing];
      if (merged.length === DEFAULT_SECTION_ORDER.length) return merged;
    }
  } catch {
    // ignore storage errors
  }
  return DEFAULT_SECTION_ORDER;
}

function formatCountdown(
  isoDate: string | null | undefined,
  language: string
): { days: number; shortDate: string } | null {
  if (!isoDate) return null;
  const target = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(target.getTime())) return null;
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diffDays = Math.round(
    (target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24)
  );
  const shortDate = target.toLocaleDateString(
    language === "nl" ? "nl-NL" : "en-US",
    { day: "numeric", month: "short" }
  );
  return { days: diffDays, shortDate };
}

export const CompanyDashboardPage: React.FC = () => {
  const {
    language,
    theme,
    aiSettings,
    selectedCompany,
    closeCompanyDashboard,
    setActiveSymbol,
    setActiveView,
    addWatchlistSymbol,
    addAlert,
    openArticleReader,
  } = useTerminalStore();

  const t = TRANSLATIONS[language];
  const activeTheme = getTheme(theme);
  const symbol = selectedCompany?.symbol ?? "AAPL";
  const fallbackName = selectedCompany?.name ?? symbol;

  const [closing, setClosing] = useState(false);
  const [overview, setOverview] = useState<CompanyOverview | null>(null);
  const [ceoInfo, setCeoInfo] = useState<CeoInfo | null>(null);

  useEffect(() => {
    setCeoInfo(null);
    const ceoName = overview?.ceo?.trim();
    if (!ceoName) return;
    let active = true;
    fetchCeoInfo(ceoName).then((info) => {
      if (active) setCeoInfo(info);
    });
    return () => {
      active = false;
    };
  }, [overview?.ceo]);
  const [financials, setFinancials] = useState<CompanyFinancials | null>(null);
  const [financialsLoading, setFinancialsLoading] = useState(true);
  const [insights, setInsights] = useState<CompanyInsights | null>(null);
  const [insightsLoading, setInsightsLoading] = useState(true);
  const [logoError, setLogoError] = useState(false);
  const [timeframe, setTimeframe] = useState<Timeframe>("1d");
  const [candles, setCandles] = useState<Candle[]>([]);
  const [dailyCandles, setDailyCandles] = useState<Candle[]>([]);
  const [benchmarkCandles, setBenchmarkCandles] = useState<Candle[]>([]);
  const [omniExpanded, setOmniExpanded] = useState(false);
  const [news, setNews] = useState<NewsItem[]>([]);
  const [addedWatch, setAddedWatch] = useState(false);

  const [showAlertInput, setShowAlertInput] = useState(false);
  const [alertPrice, setAlertPrice] = useState("");
  const [alertCond, setAlertCond] = useState<"above" | "below">("above");

  const [aiBriefOpen, setAiBriefOpen] = useState(false);
  const [aiBriefBusy, setAiBriefBusy] = useState(false);
  const [aiBrief, setAiBrief] = useState<{
    strengths: string;
    risks: string;
    valuation: string;
    conclusion: string;
  } | null>(null);

  const runCompanyAiSummary = async () => {
    setAiBriefOpen(true);
    setAiBriefBusy(true);
    const isNl = language === "nl";
    try {
      const latestYear = financials?.financials_yearly?.[0];
      const prevYear = financials?.financials_yearly?.[1];
      const revGrowth =
        latestYear && prevYear && prevYear.revenue > 0
          ? ((latestYear.revenue - prevYear.revenue) / prevYear.revenue) * 100
          : null;
      const upsidePct =
        insights?.target_mean && displayPrice > 0
          ? ((insights.target_mean - displayPrice) / displayPrice) * 100
          : null;

      if (aiSettings.provider !== "local" && aiSettings.apiKey.trim()) {
        const promptData = [
          `Bedrijf: ${displayName} (${symbol}), Sector: ${overview?.sector || "n/a"}, HQ: ${overview?.hq_location || "n/a"}, CEO: ${overview?.ceo || "n/a"}`,
          `Koers: ${displayPrice.toFixed(2)} ${overview?.currency || "USD"} (vandaag ${displayPct.toFixed(2)}%)`,
          `Waardering: MCap=${insights?.market_cap ?? "n/a"}, TrailingPE=${insights?.trailing_pe?.toFixed(1) ?? "n/a"}, FwdPE=${insights?.forward_pe?.toFixed(1) ?? "n/a"}, DivYield=${insights?.dividend_yield?.toFixed(2) ?? "0"}%`,
          `Financieel: Omzet=${latestYear?.revenue ?? "n/a"}, OmzetgroeiYoY=${revGrowth !== null ? `${revGrowth.toFixed(1)}%` : "n/a"}, Winstmarge=${latestYear?.profit_margin?.toFixed(1) ?? "n/a"}%`,
          `Analisten: Doel=${insights?.target_mean?.toFixed(2) ?? "n/a"} (${upsidePct !== null ? `${upsidePct.toFixed(1)}%` : "n/a"}), Advies=${insights?.recommendation_key || "n/a"} (${insights?.analyst_count ?? 0} analisten)`,
          `Insiders (laatste 3): ${insights?.insiders?.slice(0, 3).map((i) => `${i.name} (${i.text})`).join("; ") || "geen"}`,
          `Nieuws: ${news.slice(0, 3).map((n) => n.title).join("; ") || "geen"}`,
        ].join("\n");

        const endpoint = aiSettings.apiUrl.replace(/\/$/, "");
        const url = endpoint.endsWith("/chat/completions")
          ? endpoint
          : `${endpoint}/chat/completions`;
        const resp = await fetch(url, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${aiSettings.apiKey.trim()}`,
          },
          body: JSON.stringify({
            model: aiSettings.model || "gpt-4o-mini",
            temperature: 0.25,
            messages: [
              {
                role: "system",
                content: `Geef een scherpe samenvatting in het ${
                  isNl ? "Nederlands" : "Engels"
                } zonder emoji's. Antwoord UITSLUITEND als geldig JSON met exact de 4 keys: "strengths", "risks", "valuation", "conclusion" (elk 1-2 krachtige zinnen met concrete cijfers).`,
              },
              { role: "user", content: promptData },
            ],
          }),
        });
        if (resp.ok) {
          const j = await resp.json();
          const raw = (j?.choices?.[0]?.message?.content ?? "")
            .replace(/^```json\s*/i, "")
            .replace(/```$/i, "")
            .trim();
          try {
            const parsed = JSON.parse(raw);
            if (parsed.strengths && parsed.conclusion) {
              setAiBrief({
                strengths: String(parsed.strengths),
                risks: String(parsed.risks || "—"),
                valuation: String(parsed.valuation || "—"),
                conclusion: String(parsed.conclusion),
              });
              return;
            }
          } catch {
            // fall through to local synthesis
          }
        }
      }

      const tech = analyzeChartLocally(symbol, "1d", dailyCandles.length > 5 ? dailyCandles : candles);
      setAiBrief({
        strengths:
          revGrowth !== null && revGrowth > 0
            ? isNl
              ? `Omzetgroei van +${revGrowth.toFixed(1)}% op jaarbasis met een winstmarge van ${latestYear?.profit_margin?.toFixed(1) ?? "—"}%. ${
                  upsidePct !== null && upsidePct > 0
                    ? `Analisten zien +${upsidePct.toFixed(1)}% koerspotentieel (${insights?.analyst_count ?? 0} analisten).`
                    : ""
                }`
              : `Annual revenue growth of +${revGrowth.toFixed(1)}% with a ${latestYear?.profit_margin?.toFixed(1) ?? "—"}% profit margin.`
            : isNl
            ? `Technisch beeld is ${tech.bias} (score ${tech.score}) met een winstmarge van ${latestYear?.profit_margin?.toFixed(1) ?? "—"}%.`
            : `Technical bias is ${tech.bias} (score ${tech.score}) with ${latestYear?.profit_margin?.toFixed(1) ?? "—"}% profit margin.`,
        risks:
          insights?.trailing_pe && insights.trailing_pe > 35
            ? isNl
              ? `Hoge waardering (K/W ${insights.trailing_pe.toFixed(1)}x) maakt het aandeel gevoelig voor tegenvallende cijfers.`
              : `Elevated valuation (P/E ${insights.trailing_pe.toFixed(1)}x) increases sensitivity to earnings misses.`
            : isNl
            ? `Let op volatiliteit rond kwartaalcijfers${insights?.next_earnings_date ? ` (${insights.next_earnings_date})` : ""} en eventuele insider-verkopen.`
            : `Watch volatility around earnings${insights?.next_earnings_date ? ` (${insights.next_earnings_date})` : ""} and insider activity.`,
        valuation: isNl
          ? `Trailing K/W: ${insights?.trailing_pe?.toFixed(1) ?? "—"}x · Forward K/W: ${insights?.forward_pe?.toFixed(1) ?? "—"}x · Dividend: ${insights?.dividend_yield?.toFixed(2) ?? "0.00"}%.`
          : `Trailing P/E: ${insights?.trailing_pe?.toFixed(1) ?? "—"}x · Forward P/E: ${insights?.forward_pe?.toFixed(1) ?? "—"}x · Dividend: ${insights?.dividend_yield?.toFixed(2) ?? "0.00"}%.`,
        conclusion: isNl
          ? `${displayName} noteert op ${displayPrice.toFixed(2)} ${overview?.currency || "USD"} met technisch momentum ${tech.bias} en analistenconsensus '${(insights?.recommendation_key || "neutraal").toUpperCase()}'.`
          : `${displayName} trades at ${displayPrice.toFixed(2)} ${overview?.currency || "USD"} with ${tech.bias} technical momentum and '${(insights?.recommendation_key || "neutral").toUpperCase()}' analyst consensus.`,
      });
    } finally {
      setAiBriefBusy(false);
    }
  };

  const [editMode, setEditMode] = useState(false);
  const [sectionOrder, setSectionOrder] =
    useState<DashboardSectionId[]>(loadSectionOrder);
  const [draggingId, setDraggingId] = useState<DashboardSectionId | null>(null);
  const [dragOverId, setDragOverId] = useState<DashboardSectionId | null>(null);

  const updateSectionOrder = (next: DashboardSectionId[]) => {
    setSectionOrder(next);
    try {
      localStorage.setItem(SECTION_ORDER_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const moveSectionBy = (id: DashboardSectionId, delta: -1 | 1) => {
    const idx = sectionOrder.indexOf(id);
    const target = idx + delta;
    if (idx < 0 || target < 0 || target >= sectionOrder.length) return;
    const next = [...sectionOrder];
    const [item] = next.splice(idx, 1);
    next.splice(target, 0, item);
    updateSectionOrder(next);
  };

  const handleDragReorder = (
    fromId: DashboardSectionId,
    toId: DashboardSectionId
  ) => {
    if (fromId === toId) return;
    const fromIdx = sectionOrder.indexOf(fromId);
    const toIdx = sectionOrder.indexOf(toId);
    if (fromIdx < 0 || toIdx < 0) return;
    const next = [...sectionOrder];
    const [item] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, item);
    updateSectionOrder(next);
  };

  const chartContainerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<IChartApi | null>(null);

  const handleClose = () => {
    if (closing) return;
    setClosing(true);
    window.setTimeout(closeCompanyDashboard, 350);
  };

  useEffect(() => {
    let active = true;
    setOverview(null);
    setFinancials(null);
    setFinancialsLoading(true);
    setInsights(null);
    setInsightsLoading(true);
    setLogoError(false);
    setNews([]);

    fetchCompanyOverview(symbol)
      .then((ov) => {
        if (active && ov) setOverview(ov);
      })
      .catch(() => {});

    fetchNews(symbol)
      .then((n) => {
        if (active) setNews(n.slice(0, 6));
      })
      .catch(() => {});

    fetchCandles(symbol, "1d")
      .then((dCandles) => {
        if (active) setDailyCandles(dCandles);
      })
      .catch(() => {});

    const bench = getBenchmarkForSymbol(symbol);
    setBenchmarkCandles([]);
    fetchCandles(bench.symbol, "1d")
      .then((bCandles) => {
        if (active) setBenchmarkCandles(bCandles);
      })
      .catch(() => {});

    fetchCompanyFinancials(symbol)
      .then((fin) => {
        if (active) {
          setFinancials(fin);
          setFinancialsLoading(false);
        }
      })
      .catch(() => {
        if (active) setFinancialsLoading(false);
      });

    fetchCompanyInsights(symbol)
      .then((ins) => {
        if (active) {
          setInsights(ins);
          setInsightsLoading(false);
        }
      })
      .catch(() => {
        if (active) setInsightsLoading(false);
      });

    const timer = window.setInterval(() => {
      fetchCompanyOverview(symbol)
        .then((ov) => {
          if (active && ov) setOverview(ov);
        })
        .catch(() => {});
    }, 15000);

    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [symbol]);

  useEffect(() => {
    let active = true;
    fetchCandles(symbol, timeframe)
      .then((c) => {
        if (active) setCandles(c);
      })
      .catch(() => {
        if (active) setCandles([]);
      });
    return () => {
      active = false;
    };
  }, [symbol, timeframe]);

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
    () => analyzeChartLocally(symbol, timeframe, candles),
    [symbol, timeframe, candles]
  );

  // Calculate real multi-period returns (including live Today)
  const perfPeriods = useMemo(() => {
    const items: Array<{ label: string; val: number; isLive?: boolean }> = [];
    if (overview) {
      items.push({
        label: language === "nl" ? "Vandaag" : "Today",
        val: overview.change_percent,
        isLive: true,
      });
    }
    if (dailyCandles.length >= 2) {
      const last = overview?.price || dailyCandles[dailyCandles.length - 1].close;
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
  }, [dailyCandles, overview, language]);

  const omniScore = useMemo(
    () =>
      computeOmniScore({
        symbol,
        candles: dailyCandles,
        benchmarkCandles,
        insights,
        overview,
        financials,
        news,
        language: language === "nl" ? "nl" : "en",
      }),
    [symbol, dailyCandles, benchmarkCandles, insights, overview, financials, news, language]
  );

  const lastCandle = candles[candles.length - 1];
  const displayPrice = overview?.price || lastCandle?.close || 0;
  const displayPct = overview?.change_percent ?? 0;
  const displayDelta =
    overview && overview.previous_close > 0
      ? overview.price - overview.previous_close
      : 0;
  const isUp = displayPct >= 0;

  const week52PosPct = useMemo(() => {
    if (
      !overview?.week52_low ||
      !overview?.week52_high ||
      overview.week52_high <= overview.week52_low ||
      displayPrice <= 0
    ) {
      return null;
    }
    const pct =
      ((displayPrice - overview.week52_low) /
        (overview.week52_high - overview.week52_low)) *
      100;
    return Math.max(0, Math.min(100, pct));
  }, [overview, displayPrice]);

  const displayName = overview?.name || fallbackName;
  const sectorLabel = overview?.sector
    ? translateSector(overview.sector, language)
    : "";
  const domainLabel = overview?.website
    ? overview.website.replace(/^https?:\/\//, "")
    : "";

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
            {symbol}
          </span>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={runCompanyAiSummary}
            disabled={aiBriefBusy}
            className="px-4 py-2 rounded-full bg-[var(--oc-elevated)] hover:border-[var(--oc-accent)] border border-[var(--oc-border)] text-xs font-semibold flex items-center gap-1.5 transition active:scale-[0.98]"
          >
            <Bot className="w-3.5 h-3.5 text-[var(--oc-accent)]" />
            <span>
              {aiBriefBusy
                ? "..."
                : language === "nl"
                ? "AI Bedrijfsanalyse"
                : "AI Brief"}
            </span>
          </button>

          <button
            onClick={() => {
              addWatchlistSymbol(symbol, displayName);
              setAddedWatch(true);
              window.setTimeout(() => setAddedWatch(false), 2000);
            }}
            className="px-4 py-2 rounded-full bg-[var(--oc-elevated)] hover:opacity-90 border border-[var(--oc-border)] text-xs font-medium flex items-center gap-1.5 transition"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{addedWatch ? t.saved : t.addToWatchlist}</span>
          </button>

          <button
            onClick={() => {
              setShowAlertInput(!showAlertInput);
              setAlertPrice(displayPrice > 0 ? displayPrice.toFixed(2) : "");
            }}
            className="p-2.5 rounded-full bg-[var(--oc-elevated)] hover:opacity-90 border border-[var(--oc-border)] text-[var(--oc-muted)] hover:text-[#089981] transition"
            title={t.setAlert}
          >
            <Bell className="w-4 h-4" />
          </button>

          {editMode && (
            <button
              type="button"
              onClick={() => updateSectionOrder(DEFAULT_SECTION_ORDER)}
              className="p-2.5 rounded-full bg-[var(--oc-elevated)] hover:opacity-90 border border-[var(--oc-border)] text-[var(--oc-muted)] hover:text-[var(--oc-text)] transition"
              title={language === "nl" ? "Standaard indeling" : "Reset layout"}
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
                <span>{language === "nl" ? "Klaar" : "Done"}</span>
              </>
            ) : (
              <>
                <Pencil className="w-3.5 h-3.5 text-[var(--oc-muted)]" />
                <span>{language === "nl" ? "Indeling" : "Edit"}</span>
              </>
            )}
          </button>

          <button
            onClick={() => {
              setActiveSymbol(symbol, displayName);
              setActiveView("terminal");
            }}
            className="flex items-center gap-2 px-5 py-2.5 rounded-full bg-[var(--oc-accent)] text-[var(--oc-accent-fg)] hover:opacity-90 text-sm font-semibold transition active:scale-[0.98]"
          >
            <CandlestickChart className="w-4 h-4" />
            <span>{t.openProChart}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Main Dashboard Body */}
      <main className="flex-1 overflow-y-auto px-10 py-8">
        <div className="max-w-[1440px] w-full mx-auto space-y-6">
          {/* Company Identity Banner */}
          <section className="rounded-3xl bg-[var(--oc-surface)] border border-[var(--oc-border)] p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="flex items-center gap-5 min-w-0">
              {/* Real Company Logo or Clean Monogram */}
              {overview?.logo_url && !logoError ? (
                <div className="w-16 h-16 rounded-2xl bg-[var(--oc-elevated)] border border-[var(--oc-border)] flex items-center justify-center shrink-0 shadow-md overflow-hidden">
                  <img
                    src={overview.logo_url}
                    alt={displayName}
                    onError={(e) => {
                      const img = e.currentTarget;
                      if (domainLabel && !img.dataset.triedClearbit) {
                        img.dataset.triedClearbit = "1";
                        img.src = `https://logo.clearbit.com/${domainLabel}`;
                      } else {
                        setLogoError(true);
                      }
                    }}
                    className="w-full h-full object-contain p-1.5"
                  />
                </div>
              ) : (
                <div className="w-16 h-16 rounded-2xl bg-[var(--oc-accent)] text-[var(--oc-accent-fg)] flex items-center justify-center text-xl font-bold shrink-0 shadow-md">
                  {displayName.slice(0, 2).toUpperCase()}
                </div>
              )}

              <div className="min-w-0 space-y-1.5">
                <div className="flex items-center gap-3 flex-wrap">
                  <h1 className="text-2xl sm:text-3xl font-bold tracking-tight truncate">
                    {displayName}
                  </h1>
                  <span className="px-3 py-0.5 rounded-full bg-[var(--oc-bg)] border border-[var(--oc-border)] text-xs font-mono">
                    {symbol}
                  </span>
                </div>

                <div className="flex items-center gap-2.5 flex-wrap text-xs text-[var(--oc-muted)]">
                  {overview?.exchange && <span>{overview.exchange}</span>}
                  {sectorLabel && (
                    <>
                      <span>•</span>
                      <span className="text-[var(--oc-accent)] font-medium">
                        {sectorLabel}
                      </span>
                    </>
                  )}
                  {overview?.industry && (
                    <>
                      <span>•</span>
                      <span>{overview.industry}</span>
                    </>
                  )}
                  {overview?.website && (
                    <>
                      <span>•</span>
                      <button
                        type="button"
                        onClick={() => openExternalUrl(overview.website)}
                        className="inline-flex items-center gap-1 text-[var(--oc-text)] hover:text-[var(--oc-accent)] transition"
                      >
                        <Globe className="w-3 h-3" />
                        <span>{domainLabel}</span>
                        <ExternalLink className="w-3 h-3" />
                      </button>
                    </>
                  )}
                </div>

                {/* CEO, HQ, Earnings & Ex-Dividend Pills */}
                {(() => {
                  const earnCd = formatCountdown(
                    insights?.next_earnings_date,
                    language
                  );
                  const divCd = formatCountdown(
                    insights?.ex_dividend_date,
                    language
                  );
                  const showEarn = earnCd && earnCd.days >= 0 && earnCd.days <= 365;
                  const showDiv = divCd && divCd.days >= 0 && divCd.days <= 365;
                  const showCeo = Boolean(overview?.ceo);
                  const showHq = Boolean(overview?.hq_location);
                  const marketHours = getMarketHoursInfo(symbol, overview?.exchange);
                  const isNl = language === "nl";
                  return (
                    <div className="flex items-center gap-2 flex-wrap pt-1">
                      <span
                        title={`${marketHours.exchangeTz}`}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[var(--oc-elevated)] border border-[var(--oc-border)] text-[11px] text-[var(--oc-text)]"
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                            marketHours.isOpen
                              ? "bg-[#089981] animate-pulse"
                              : "bg-[var(--oc-muted)]"
                          }`}
                        />
                        <Clock className="w-3 h-3 text-[var(--oc-muted)]" />
                        <span
                          className={`font-medium ${
                            marketHours.isOpen
                              ? "text-[#089981]"
                              : "text-[var(--oc-muted)]"
                          }`}
                        >
                          {marketHours.isOpen
                            ? isNl
                              ? "Markt Open"
                              : "Market Open"
                            : isNl
                            ? "Gesloten"
                            : "Closed"}
                        </span>
                        <span className="font-mono text-[var(--oc-muted)]">
                          {marketHours.is24_7
                            ? "24/7"
                            : marketHours.is23_5
                            ? `${marketHours.openLocal}–${marketHours.closeLocal} (23/5)`
                            : `${marketHours.openLocal}–${marketHours.closeLocal} ${marketHours.localTzShort}`}
                        </span>
                      </span>
                      {showCeo && overview?.ceo && (
                        <button
                          type="button"
                          onClick={async () => {
                            const url =
                              ceoInfo?.url ||
                              (await fetchCeoInfo(overview.ceo!).then((r) => r.url));
                            if (url) {
                              openArticleReader({
                                title: `${overview.ceo} — Wikipedia`,
                                link: url,
                                source: "Wikipedia",
                              });
                            }
                          }}
                          title={
                            isNl
                              ? `Bekijk ${overview.ceo} op Wikipedia`
                              : `View ${overview.ceo} on Wikipedia`
                          }
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[var(--oc-elevated)] hover:border-[var(--oc-accent)] border border-[var(--oc-border)] text-[11px] text-[var(--oc-text)] transition cursor-pointer"
                        >
                          <User className="w-3 h-3 text-[var(--oc-accent)]" />
                          <span>
                            <span className="text-[var(--oc-muted)]">CEO:</span>{" "}
                            <span className="font-medium">{overview.ceo}</span>
                            {ceoInfo?.origin && (
                              <span className="text-[var(--oc-muted)]">
                                {" "}
                                • {ceoInfo.origin}
                              </span>
                            )}
                          </span>
                          <ExternalLink className="w-2.5 h-2.5 text-[var(--oc-muted)]" />
                        </button>
                      )}
                      {showHq && overview?.hq_location && (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[var(--oc-bg)] border border-[var(--oc-border)] text-[11px] text-[var(--oc-muted)]">
                          <MapPin className="w-3 h-3 text-[var(--oc-accent)]" />
                          <span>
                            {isNl ? "Hoofdzetel:" : "HQ:"}{" "}
                            <span className="text-[var(--oc-text)] font-medium">
                              {overview.hq_location}
                            </span>
                          </span>
                        </span>
                      )}
                      {showEarn && earnCd && (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[var(--oc-bg)] border border-[var(--oc-border)] text-[11px] text-[var(--oc-muted)]">
                          <Calendar className="w-3 h-3 text-[var(--oc-accent)]" />
                          <span>
                            {earnCd.days === 0
                              ? isNl
                                ? "Cijfers vandaag"
                                : "Earnings today"
                              : isNl
                              ? `Cijfers over ${earnCd.days} d (${earnCd.shortDate})`
                              : `Earnings in ${earnCd.days}d (${earnCd.shortDate})`}
                          </span>
                        </span>
                      )}
                      {showDiv && divCd && (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[var(--oc-bg)] border border-[var(--oc-border)] text-[11px] text-[var(--oc-muted)]">
                          <Coins className="w-3 h-3 text-[#089981]" />
                          <span>
                            {divCd.days === 0
                              ? isNl
                                ? "Ex-dividend vandaag"
                                : "Ex-dividend today"
                              : isNl
                              ? `Ex-dividend over ${divCd.days} d (${divCd.shortDate})`
                              : `Ex-div in ${divCd.days}d (${divCd.shortDate})`}
                          </span>
                        </span>
                      )}
                    </div>
                  );
                })()}
              </div>
            </div>

            {/* Unified Live Performance Strip (Today + Sparkline + 1W/1M/3M/1Y) */}
            {(overview || perfPeriods.filter((p) => !p.isLive).length > 0) && (
              <div className="rounded-2xl bg-[var(--oc-elevated)] border border-[var(--oc-border)] overflow-hidden flex flex-col sm:flex-row items-stretch shrink-0">
                {overview && (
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
                        <span>{language === "nl" ? "Vandaag" : "Today"}</span>
                      </div>
                      <div
                        className={`text-xl font-mono font-bold tracking-tight leading-none ${
                          isUp ? "text-[#089981]" : "text-[#f23645]"
                        }`}
                      >
                        {isUp ? "+" : ""}
                        {displayPct.toFixed(2)}%
                      </div>
                      {overview.previous_close > 0 && (
                        <div className="text-[11px] font-mono text-[var(--oc-muted)]">
                          {displayDelta >= 0 ? "+" : ""}
                          {displayDelta.toFixed(2)} {overview.currency}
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
                      overview ? "border-t sm:border-t-0 sm:border-l border-[var(--oc-border)]" : ""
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

          {/* Omni Score (1-10) Multi-Factor & Explainable Alpha Signals */}
          {(() => {
            const scoreColor = getOmniScoreColor(omniScore.score);
            const isNl = language === "nl";
            const subItems = [
              {
                key: "technical",
                label: isNl ? "Technisch" : "Technical",
                val: omniScore.subScores.technical,
              },
              {
                key: "fundamental",
                label: isNl ? "Fundamenteel" : "Fundamental",
                val: omniScore.subScores.fundamental,
              },
              {
                key: "sentiment",
                label: "Sentiment",
                val: omniScore.subScores.sentiment,
              },
              {
                key: "risk",
                label: isNl ? "Stabiliteit" : "Stability",
                val: omniScore.subScores.risk,
              },
            ];
            const posSignals = omniScore.signals.filter(
              (s) => s.type === "positive"
            );
            const negSignals = omniScore.signals.filter(
              (s) => s.type === "negative"
            );
            return (
              <section className="rounded-3xl bg-[var(--oc-surface)] border border-[var(--oc-border)] overflow-hidden transition-all">
                {/* Ultra-Clean Summary Bar */}
                <button
                  type="button"
                  onClick={() => setOmniExpanded((v) => !v)}
                  className="w-full px-6 py-4 flex flex-wrap items-center justify-between gap-4 hover:bg-[var(--oc-elevated)]/30 transition text-left"
                >
                  <div className="flex items-center gap-3.5">
                    <div className="flex items-baseline gap-1 font-mono">
                      <span
                        style={{ color: scoreColor }}
                        className="text-2xl font-bold tracking-tight"
                      >
                        {omniScore.score}
                      </span>
                      <span className="text-xs text-[var(--oc-muted)]">/10</span>
                    </div>
                    <div className="h-4 w-px bg-[var(--oc-border)]" />
                    <div className="flex items-center gap-2.5">
                      <span className="text-sm font-medium text-[var(--oc-text)]">
                        Omni Score
                      </span>
                      <span
                        style={{
                          backgroundColor: `${scoreColor}16`,
                          color: scoreColor,
                        }}
                        className="px-2.5 py-0.5 rounded-full text-[11px] font-medium"
                      >
                        {omniScore.ratingLabel}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-5 text-xs font-mono text-[var(--oc-muted)]">
                    <div className="hidden sm:flex items-center gap-3">
                      <span>
                        Tech <span className="text-[var(--oc-text)] font-medium">{omniScore.subScores.technical}</span>
                      </span>
                      <span>
                        Fund <span className="text-[var(--oc-text)] font-medium">{omniScore.subScores.fundamental}</span>
                      </span>
                      <span>
                        Sent <span className="text-[var(--oc-text)] font-medium">{omniScore.subScores.sentiment}</span>
                      </span>
                      <span>
                        Stab <span className="text-[var(--oc-text)] font-medium">{omniScore.subScores.risk}</span>
                      </span>
                    </div>
                    {omniScore.benchmarkAlpha3m !== null && (
                      <div className="flex items-center gap-1.5">
                        <span>{omniScore.benchmarkLabel}</span>
                        <span
                          className={`font-medium ${
                            omniScore.benchmarkAlpha3m >= 0
                              ? "text-[#089981]"
                              : "text-[#f23645]"
                          }`}
                        >
                          {omniScore.benchmarkAlpha3m >= 0 ? "+" : ""}
                          {omniScore.benchmarkAlpha3m.toFixed(1)}%
                        </span>
                      </div>
                    )}
                    {omniScore.historicalWinRate && (
                      <div className="flex items-center gap-1.5">
                        <span>Win</span>
                        <span className="text-[var(--oc-text)] font-medium">
                          {omniScore.historicalWinRate.winRatePct}%
                        </span>
                      </div>
                    )}
                    <ChevronDown
                      className={`w-4 h-4 text-[var(--oc-muted)] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                        omniExpanded ? "rotate-180" : "rotate-0"
                      }`}
                    />
                  </div>
                </button>

                {/* Smooth Animated Expandable Breakdown */}
                <div
                  className={`grid transition-[grid-template-rows,opacity] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                    omniExpanded
                      ? "grid-rows-[1fr] opacity-100"
                      : "grid-rows-[0fr] opacity-0 pointer-events-none"
                  }`}
                >
                  <div className="overflow-hidden">
                    <div
                      className={`px-6 pb-6 pt-5 border-t border-[var(--oc-border)]/80 space-y-6 transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                        omniExpanded ? "translate-y-0" : "-translate-y-2"
                      }`}
                    >
                      {/* 4 Borderless Factor Columns */}
                      <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
                        {subItems.map((sub, i) => {
                          const c = getOmniScoreColor(sub.val);
                          return (
                            <div key={sub.key} className="space-y-2">
                              <div className="flex items-baseline justify-between">
                                <span className="text-xs text-[var(--oc-muted)]">
                                  {sub.label}
                                </span>
                                <span className="font-mono text-xs font-semibold text-[var(--oc-text)]">
                                  {sub.val}
                                  <span className="text-[10px] text-[var(--oc-muted)] font-normal">
                                    /10
                                  </span>
                                </span>
                              </div>
                              <div className="h-1 w-full rounded-full bg-[var(--oc-border)]/70 overflow-hidden">
                                <div
                                  className="h-full rounded-full transition-all duration-700 ease-[cubic-bezier(0.22,1,0.36,1)]"
                                  style={{
                                    width: omniExpanded ? `${sub.val * 10}%` : "0%",
                                    backgroundColor: c,
                                    transitionDelay: omniExpanded ? `${i * 55}ms` : "0ms",
                                  }}
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      {/* Clean 2-Column Drivers */}
                      {(posSignals.length > 0 || negSignals.length > 0) && (
                        <div className="grid md:grid-cols-2 gap-6 pt-2 border-t border-[var(--oc-border)]/50">
                          <div className="space-y-2">
                            <div className="text-[11px] font-medium text-[var(--oc-muted)]">
                              {isNl ? "Sterke punten" : "Strengths"}
                            </div>
                            <div className="space-y-1.5">
                              {posSignals.length === 0 ? (
                                <div className="text-xs text-[var(--oc-muted)]">—</div>
                              ) : (
                                posSignals.map((sig) => (
                                  <div
                                    key={sig.id}
                                    className="flex items-center justify-between gap-3 text-xs py-1"
                                  >
                                    <span className="flex items-center gap-2 text-[var(--oc-text)] truncate">
                                      <span className="text-[#089981] font-mono font-bold">+</span>
                                      <span className="truncate">{sig.label}</span>
                                    </span>
                                    <span className="font-mono text-[11px] text-[var(--oc-muted)] shrink-0">
                                      {sig.detail}
                                    </span>
                                  </div>
                                ))
                              )}
                            </div>
                          </div>

                          <div className="space-y-2">
                            <div className="text-[11px] font-medium text-[var(--oc-muted)]">
                              {isNl ? "Aandachtspunten" : "Headwinds"}
                            </div>
                            <div className="space-y-1.5">
                              {negSignals.length === 0 ? (
                                <div className="text-xs text-[var(--oc-muted)]">—</div>
                              ) : (
                                negSignals.map((sig) => (
                                  <div
                                    key={sig.id}
                                    className="flex items-center justify-between gap-3 text-xs py-1"
                                  >
                                    <span className="flex items-center gap-2 text-[var(--oc-text)] truncate">
                                      <span className="text-[#f23645] font-mono font-bold">−</span>
                                      <span className="truncate">{sig.label}</span>
                                    </span>
                                    <span className="font-mono text-[11px] text-[var(--oc-muted)] shrink-0">
                                      {sig.detail}
                                    </span>
                                  </div>
                                ))
                              )}
                            </div>
                          </div>
                        </div>
                      )}

                      {/* Quiet Footer Metadata */}
                      <div className="flex items-center justify-end gap-3 text-[11px] font-mono text-[var(--oc-muted)]">
                        <span>Data {omniScore.dataCoveragePct}%</span>
                        {omniScore.historicalWinRate && (
                          <>
                            <span>·</span>
                            <span>
                              3M Setup {omniScore.historicalWinRate.wins}/
                              {omniScore.historicalWinRate.samples} (
                              {omniScore.historicalWinRate.winRatePct}%)
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </section>
            );
          })()}

          {/* Optional AI 4-Point Company Brief */}
          {aiBriefOpen && (
            <section className="rounded-3xl bg-[var(--oc-surface)] border border-[var(--oc-accent)]/40 p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[var(--oc-text)]">
                  <Bot className="w-4 h-4 text-[var(--oc-accent)]" />
                  <span>
                    {language === "nl"
                      ? `AI Bedrijfsanalyse — ${displayName}`
                      : `AI Company Brief — ${displayName}`}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setAiBriefOpen(false)}
                  className="p-1.5 rounded-full hover:bg-[var(--oc-elevated)] text-[var(--oc-muted)] hover:text-[var(--oc-text)] transition"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {aiBriefBusy || !aiBrief ? (
                <div className="flex items-center gap-2.5 text-xs text-[var(--oc-muted)] py-3">
                  <span className="w-3.5 h-3.5 rounded-full border-[1.5px] border-[var(--oc-muted)]/40 border-t-[var(--oc-text)] animate-spin" />
                  <span>
                    {language === "nl"
                      ? "Alle live cijfers, analisten & nieuws samenvatten..."
                      : "Synthesizing live financials, analysts & news..."}
                  </span>
                </div>
              ) : (
                <div className="grid sm:grid-cols-2 gap-3 text-xs">
                  <div className="rounded-2xl bg-[var(--oc-elevated)] border border-[var(--oc-border)] p-4 space-y-1">
                    <div className="font-semibold text-[#089981] flex items-center gap-1.5">
                      <TrendingUp className="w-3.5 h-3.5" />
                      <span>
                        {language === "nl" ? "Sterke punten" : "Strengths"}
                      </span>
                    </div>
                    <p className="text-[var(--oc-text)]/90 leading-relaxed">
                      {aiBrief.strengths}
                    </p>
                  </div>
                  <div className="rounded-2xl bg-[var(--oc-elevated)] border border-[var(--oc-border)] p-4 space-y-1">
                    <div className="font-semibold text-[#f23645] flex items-center gap-1.5">
                      <ShieldAlert className="w-3.5 h-3.5" />
                      <span>{language === "nl" ? "Risico's" : "Risks"}</span>
                    </div>
                    <p className="text-[var(--oc-text)]/90 leading-relaxed">
                      {aiBrief.risks}
                    </p>
                  </div>
                  <div className="rounded-2xl bg-[var(--oc-elevated)] border border-[var(--oc-border)] p-4 space-y-1">
                    <div className="font-semibold text-[var(--oc-accent)] flex items-center gap-1.5">
                      <Coins className="w-3.5 h-3.5" />
                      <span>{language === "nl" ? "Waardering" : "Valuation"}</span>
                    </div>
                    <p className="text-[var(--oc-text)]/90 leading-relaxed">
                      {aiBrief.valuation}
                    </p>
                  </div>
                  <div className="rounded-2xl bg-[var(--oc-elevated)] border border-[var(--oc-border)] p-4 space-y-1">
                    <div className="font-semibold text-[var(--oc-text)] flex items-center gap-1.5">
                      <Check className="w-3.5 h-3.5 text-[#089981]" />
                      <span>{language === "nl" ? "Conclusie" : "Conclusion"}</span>
                    </div>
                    <p className="text-[var(--oc-text)]/90 leading-relaxed">
                      {aiBrief.conclusion}
                    </p>
                  </div>
                </div>
              )}
            </section>
          )}

          {/* Optional Inline Alert Bar */}
          {showAlertInput && (
            <div className="rounded-3xl bg-[var(--oc-surface)] border border-[var(--oc-accent)]/50 px-5 py-3.5 flex flex-wrap items-center gap-3 text-xs">
              <span className="font-semibold">
                {t.newPriceAlert} ({symbol}):
              </span>
              <select
                value={alertCond}
                onChange={(e) => setAlertCond(e.target.value as "above" | "below")}
                className="bg-[var(--oc-bg)] border border-[var(--oc-border)] rounded-full px-3 py-1.5 outline-none"
              >
                <option value="above">{t.above}</option>
                <option value="below">{t.below}</option>
              </select>
              <input
                type="number"
                step="any"
                value={alertPrice}
                onChange={(e) => setAlertPrice(e.target.value)}
                placeholder={t.targetPrice}
                className="w-36 bg-[var(--oc-bg)] border border-[var(--oc-border)] rounded-full px-3.5 py-1.5 font-mono outline-none"
              />
              <button
                onClick={() => {
                  const p = parseFloat(alertPrice);
                  if (!isNaN(p) && p > 0) {
                    addAlert(symbol, alertCond, p);
                    setShowAlertInput(false);
                  }
                }}
                className="px-4 py-1.5 rounded-full bg-[var(--oc-accent)] text-[var(--oc-accent-fg)] font-semibold"
              >
                {t.setAlert}
              </button>
            </div>
          )}

          {/* Reorderable Dashboard Sections */}
          {sectionOrder.map((secId, secIdx) => {
            const sectionTitles: Record<DashboardSectionId, string> = {
              chart_stats:
                language === "nl"
                  ? "Koersgrafiek & Statistieken"
                  : "Price Chart & Key Stats",
              valuation_analyst:
                language === "nl"
                  ? "Waardering & Analisten-koersdoelen"
                  : "Valuation & Analyst Price Targets",
              ai_news:
                language === "nl"
                  ? "AI Analyse & Bedrijfsnieuws"
                  : "AI Analysis & Company News",
              financials:
                language === "nl"
                  ? "Kwartaalcijfers (EPS & Omzet)"
                  : "Quarterly Financials (EPS & Revenue)",
              holders_insiders:
                language === "nl"
                  ? "Grootaandeelhouders & Insider Trading"
                  : "Major Holders & Insider Trading",
            };

            let content: React.ReactNode = null;
            if (secId === "chart_stats") {
              content = (
                <div className="grid lg:grid-cols-12 gap-6">
            {/* Mini Chart Card */}
            <div className="lg:col-span-8 rounded-3xl bg-[var(--oc-surface)] border border-[var(--oc-border)] p-6 flex flex-col gap-4">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-baseline gap-3">
                  <span className="text-4xl font-mono font-bold">
                    {displayPrice > 0
                      ? displayPrice.toFixed(displayPrice < 10 ? 4 : 2)
                      : "—"}
                  </span>
                  {overview?.currency && (
                    <span className="text-sm text-[var(--oc-muted)] font-mono">
                      {overview.currency}
                    </span>
                  )}
                  {(() => {
                    const showChartRange = timeframe !== "1d" && candles.length >= 2 && candles[0].close > 0 && displayPrice > 0;
                    const badgeDelta = showChartRange ? displayPrice - candles[0].close : displayDelta;
                    const badgePct = showChartRange ? ((displayPrice - candles[0].close) / candles[0].close) * 100 : displayPct;
                    const badgeUp = badgePct >= 0;
                    const hasDelta = showChartRange || (overview && overview.previous_close > 0);
                    const dec = displayPrice > 0 && displayPrice < 10 ? 4 : 2;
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
                            ? `${badgeDelta >= 0 ? "+" : ""}${badgeDelta.toFixed(dec)} (${badgeUp ? "+" : ""}${badgePct.toFixed(2)}%)`
                            : `${badgeUp ? "+" : ""}${badgePct.toFixed(2)}%`}
                        </span>
                        <span className="text-[11px] font-sans font-medium opacity-80">
                          {showChartRange
                            ? timeframe
                            : language === "nl"
                            ? "vandaag"
                            : "today"}
                        </span>
                      </span>
                    );
                  })()}
                </div>

                {/* Mini Timeframe Switcher */}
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

            {/* Right Column: About + Key Stats */}
            <div className="lg:col-span-4 space-y-6 flex flex-col">
              {overview?.description && (
                <div className="rounded-3xl bg-[var(--oc-surface)] border border-[var(--oc-border)] p-6 space-y-2.5">
                  <div className="flex items-center gap-2 text-sm font-semibold">
                    <Building2 className="w-4 h-4 text-[var(--oc-accent)]" />
                    <span>{displayName}</span>
                  </div>
                  <p className="text-xs text-[var(--oc-muted)] leading-relaxed line-clamp-5">
                    {overview.description}
                  </p>
                </div>
              )}

              <div className="flex-1 rounded-3xl bg-[var(--oc-surface)] border border-[var(--oc-border)] p-6 flex flex-col justify-between gap-4">
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-3">
                    <div className="p-3.5 rounded-2xl bg-[var(--oc-bg)] border border-[var(--oc-border)]">
                      <div className="text-[11px] text-[var(--oc-muted)]">
                        {t.prevClose}
                      </div>
                      <div className="text-base font-mono font-semibold mt-1">
                        {overview?.previous_close
                          ? overview.previous_close.toFixed(
                              overview.previous_close < 10 ? 4 : 2
                            )
                          : "—"}
                      </div>
                    </div>

                    <div className="p-3.5 rounded-2xl bg-[var(--oc-bg)] border border-[var(--oc-border)]">
                      <div className="text-[11px] text-[var(--oc-muted)]">
                        {t.volumeLabel}
                      </div>
                      <div className="text-base font-mono font-semibold mt-1">
                        {overview?.volume
                          ? overview.volume >= 1_000_000
                            ? `${(overview.volume / 1_000_000).toFixed(2)}M`
                            : overview.volume.toLocaleString("nl-NL", {
                                maximumFractionDigits: 0,
                              })
                          : "—"}
                      </div>
                    </div>
                  </div>

                  <div className="p-3.5 rounded-2xl bg-[var(--oc-bg)] border border-[var(--oc-border)] flex justify-between text-xs">
                    <span className="text-[var(--oc-muted)]">{t.dayRange}</span>
                    <span className="font-mono">
                      {overview?.day_low != null && overview?.day_high != null
                        ? `${overview.day_low.toFixed(2)} — ${overview.day_high.toFixed(2)}`
                        : "—"}
                    </span>
                  </div>

                  <div className="p-3.5 rounded-2xl bg-[var(--oc-bg)] border border-[var(--oc-border)] space-y-2">
                    <div className="flex justify-between text-xs">
                      <span className="text-[var(--oc-muted)]">{t.week52Range}</span>
                      <span className="font-mono">
                        {overview?.week52_low != null &&
                        overview?.week52_high != null
                          ? `${overview.week52_low.toFixed(2)} — ${overview.week52_high.toFixed(2)}`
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
                  <h2 className="text-sm font-semibold">{t.technicalSnapshot}</h2>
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

            {/* Company News */}
            <div className="lg:col-span-6 rounded-3xl bg-[var(--oc-surface)] border border-[var(--oc-border)] p-6 space-y-4">
              <div className="flex items-center gap-2">
                <Newspaper className="w-4 h-4 text-[var(--oc-accent)]" />
                <h2 className="text-sm font-semibold">
                  {t.companyNews} ({symbol})
                </h2>
              </div>

              <div className="divide-y divide-[var(--oc-border)]">
                {news.length === 0 ? (
                  <div className="py-6 text-sm text-[var(--oc-muted)] text-center">
                    {t.loadingNews}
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
            } else if (secId === "valuation_analyst") {
              content = (
                <CompanyValuationSection
                  insights={insights}
                  loading={insightsLoading}
                  currentPrice={displayPrice}
                  language={language}
                />
              );
            } else if (secId === "financials") {
              content = (
                <CompanyFinancialsSection
                  financials={financials}
                  loading={financialsLoading}
                  language={language}
                />
              );
            } else if (secId === "holders_insiders") {
              content = (
                <CompanyInsidersSection
                  insights={insights}
                  loading={insightsLoading}
                  language={language}
                />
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
                        {language === "nl"
                          ? "Sleep om te verplaatsen"
                          : "Drag to reorder"}
                      </span>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={secIdx === 0}
                        onClick={() => moveSectionBy(secId, -1)}
                        className="p-1.5 rounded-full bg-[var(--oc-surface)] border border-[var(--oc-border)] text-[var(--oc-muted)] hover:text-[var(--oc-text)] disabled:opacity-30 transition"
                        title={language === "nl" ? "Omhoog" : "Move up"}
                      >
                        <ChevronUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={secIdx === sectionOrder.length - 1}
                        onClick={() => moveSectionBy(secId, 1)}
                        className="p-1.5 rounded-full bg-[var(--oc-surface)] border border-[var(--oc-border)] text-[var(--oc-muted)] hover:text-[var(--oc-text)] disabled:opacity-30 transition"
                        title={language === "nl" ? "Omlaag" : "Move down"}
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
