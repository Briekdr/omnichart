import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  CandlestickData,
  ColorType,
  CrosshairMode,
  IChartApi,
  ISeriesApi,
  LineData,
  SeriesType,
  UTCTimestamp,
  createChart,
} from "lightweight-charts";
import { ArrowUpRight, X } from "lucide-react";
import { useTerminalStore } from "../store/useTerminalStore";
import { getTheme } from "../utils/themes";
import { translateSector } from "../utils/i18n";
import {
  Candle,
  ChartPaneConfig,
  DrawingPoint,
} from "../types/market";
import {
  fetchCandles,
  fetchCompanyOverview,
  fetchWatchlistQuotes,
  subscribeBinanceKline,
} from "../services/marketData";
import {
  calculateBollingerBands,
  calculateEMA,
  calculateMACD,
  calculateRSI,
  calculateSMA,
  calculateVWAP,
} from "../utils/indicators";

interface Props {
  pane: ChartPaneConfig;
}

const FIB_LEVELS = [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1];

const BRAND_COLOR_HINTS: Record<string, string> = {
  NVDA: "#76b900",
  "SYENS.BR": "#ff5500",
  "DIE.BR": "#3b82f6",
  "AGS.BR": "#089981",
  "PRX.AS": "#2962ff",
  ASML: "#3b82f6",
  "ASML.AS": "#3b82f6",
  AMD: "#ef4444",
  TSLA: "#e31937",
  AAPL: "#60a5fa",
  MSFT: "#00a4ef",
  GOOGL: "#4285f4",
  AMZN: "#ff9900",
  META: "#0668e1",
  ANT: "#d97757",
  BTCUSDT: "#f7931a",
  ETHUSDT: "#627eea",
  SOLUSDT: "#14f195",
};

const SECTOR_COLOR_HINTS: Record<string, string> = {
  Technology: "#3b82f6",
  "Basic Materials": "#f97316",
  "Financial Services": "#10b981",
  Healthcare: "#06b6d4",
  "Consumer Cyclical": "#a855f7",
  Industrials: "#eab308",
  Energy: "#f59e0b",
  "Communication Services": "#ec4899",
  "Consumer Defensive": "#22c55e",
  "Real Estate": "#8b5cf6",
  Utilities: "#14b8a6",
};

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace("#", "");
  if (clean.length !== 6) return `rgba(41, 98, 255, ${alpha})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function extractDominantColorFromImage(img: HTMLImageElement): string | null {
  try {
    const canvas = document.createElement("canvas");
    canvas.width = 16;
    canvas.height = 16;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0, 16, 16);
    const data = ctx.getImageData(0, 0, 16, 16).data;
    let bestScore = -1;
    let bestHex: string | null = null;
    for (let i = 0; i < data.length; i += 4) {
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const a = data[i + 3];
      if (a < 140) continue;
      const max = Math.max(r, g, b);
      const min = Math.min(r, g, b);
      const sat = max === 0 ? 0 : (max - min) / max;
      const lum = (r + g + b) / 3;
      if (lum > 235 || lum < 25 || sat < 0.2) continue;
      const score = sat * 2 + (1 - Math.abs(lum - 135) / 135);
      if (score > bestScore) {
        bestScore = score;
        bestHex =
          "#" +
          [r, g, b].map((x) => x.toString(16).padStart(2, "0")).join("");
      }
    }
    return bestHex;
  } catch {
    return null;
  }
}

export const ChartPane: React.FC<Props> = ({ pane }) => {
  const {
    theme,
    language,
    activePaneId,
    activeDrawingTool,
    setActivePaneId,
    removeIndicatorFromPane,
    addDrawingToPane,
    setActiveDrawingTool,
    setPaneCandles,
    checkAlertsForPrice,
    openCompanyDashboard,
  } = useTerminalStore();

  const isActive = activePaneId === pane.id;
  const isNl = language === "nl";

  const mainContainerRef = useRef<HTMLDivElement | null>(null);
  const oscContainerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const oscChartRef = useRef<IChartApi | null>(null);
  const mainSeriesRef = useRef<ISeriesApi<SeriesType> | null>(null);
  const volumeSeriesRef = useRef<ISeriesApi<"Histogram"> | null>(null);
  const overlaySeriesRef = useRef<Array<ISeriesApi<SeriesType>>>([]);

  const [candles, setCandles] = useState<Candle[]>([]);
  const candlesRef = useRef<Candle[]>([]);
  useEffect(() => {
    candlesRef.current = candles;
  }, [candles]);
  const [resolvedName, setResolvedName] = useState<string>(pane.name || pane.symbol);
  const [companyMeta, setCompanyMeta] = useState<{
    logoUrl: string;
    sector: string;
    exchange: string;
  } | null>(null);
  const [brandColor, setBrandColor] = useState<string>(
    BRAND_COLOR_HINTS[pane.symbol.toUpperCase()] ?? "#2962ff"
  );
  const [liveQuote, setLiveQuote] = useState<{
    price: number;
    changePercent: number;
    currency: string;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [hoverCandle, setHoverCandle] = useState<Candle | null>(null);
  const [pendingPoint, setPendingPoint] = useState<DrawingPoint | null>(null);
  const [mousePoint, setMousePoint] = useState<DrawingPoint | null>(null);
  const [, setDrawTick] = useState(0);

  // Resolve full company name, logo, sector & real daily live quote for pane header
  useEffect(() => {
    let active = true;
    const sym = pane.symbol.trim().toUpperCase();
    const initialName = pane.name?.trim();
    setResolvedName(initialName && initialName.toUpperCase() !== sym ? initialName : sym);
    setCompanyMeta(null);
    setBrandColor(BRAND_COLOR_HINTS[sym] ?? "#2962ff");
    setLiveQuote(null);

    const isEquity =
      !sym.endsWith("USDT") &&
      !sym.endsWith("USDC") &&
      !sym.endsWith("BUSD") &&
      !sym.includes("=X") &&
      !sym.includes("=F") &&
      !sym.startsWith("^");

    if (isEquity) {
      fetchCompanyOverview(sym)
        .then((ov) => {
          if (!active || !ov) return;
          if (ov.name) setResolvedName(ov.name);
          setCompanyMeta({
            logoUrl: ov.logo_url || "",
            sector: ov.sector || "",
            exchange: ov.exchange || "",
          });
          if (!BRAND_COLOR_HINTS[sym] && ov.sector && SECTOR_COLOR_HINTS[ov.sector]) {
            setBrandColor(SECTOR_COLOR_HINTS[ov.sector]);
          }
          if (ov.logo_url && !BRAND_COLOR_HINTS[sym]) {
            const img = new Image();
            img.crossOrigin = "anonymous";
            img.onload = () => {
              if (!active) return;
              const extracted = extractDominantColorFromImage(img);
              if (extracted) setBrandColor(extracted);
            };
            img.src = ov.logo_url;
          }
        })
        .catch(() => {});
    }

    const loadQuote = async () => {
      const list = await fetchWatchlistQuotes([sym]).catch(() => []);
      if (!active || list.length === 0) return;
      const q = list[0];
      if (q.price > 0) {
        setLiveQuote({
          price: q.price,
          changePercent: q.changePercent,
          currency: (q.currency || "USD").toUpperCase(),
        });
      }
    };
    loadQuote();
    const t = window.setInterval(loadQuote, 15000);
    return () => {
      active = false;
      clearInterval(t);
    };
  }, [pane.symbol, pane.name]);

  const hasOscillator = useMemo(
    () => pane.indicators.some((i) => i.type === "RSI" || i.type === "MACD"),
    [pane.indicators]
  );

  // Fetch historical candles & subscribe to live updates
  useEffect(() => {
    let cancelled = false;
    let unsubscribeWs: (() => void) | null = null;
    let pollTimer: number | null = null;

    const loadData = async () => {
      setLoading(true);
      setError(null);
      try {
        const data = await fetchCandles(pane.symbol, pane.timeframe);
        if (cancelled) return;
        setCandles(data);
        setPaneCandles(pane.id, data);
        if (data.length > 0) {
          checkAlertsForPrice(pane.symbol, data[data.length - 1].close);
        }

        // Subscribe to Binance WS for crypto
        unsubscribeWs = subscribeBinanceKline(
          pane.symbol,
          pane.timeframe,
          (liveCandle) => {
            if (cancelled) return;
            setCandles((prev) => {
              if (prev.length === 0) return [liveCandle];
              const last = prev[prev.length - 1];
              let next: Candle[];
              if (last.time === liveCandle.time) {
                next = [...prev.slice(0, -1), liveCandle];
              } else if (liveCandle.time > last.time) {
                next = [...prev, liveCandle];
              } else {
                next = prev;
              }
              setPaneCandles(pane.id, next);
              return next;
            });
            checkAlertsForPrice(pane.symbol, liveCandle.close);
          }
        );

        // Polling fallback for Yahoo Finance assets (every 15s)
        if (!unsubscribeWs) {
          pollTimer = window.setInterval(async () => {
            try {
              const fresh = await fetchCandles(pane.symbol, pane.timeframe);
              if (!cancelled && fresh.length > 0) {
                setCandles(fresh);
                setPaneCandles(pane.id, fresh);
                checkAlertsForPrice(pane.symbol, fresh[fresh.length - 1].close);
              }
            } catch {
              // ignore transient poll error
            }
          }, 15000);
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : "Kon marktdata niet laden"
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    loadData();

    return () => {
      cancelled = true;
      if (unsubscribeWs) unsubscribeWs();
      if (pollTimer !== null) clearInterval(pollTimer);
    };
  }, [pane.symbol, pane.timeframe, pane.id, setPaneCandles, checkAlertsForPrice]);

  const activeTheme = getTheme(theme);

  // Sync theme changes to Lightweight Charts (keep background transparent for brand watermark & glow)
  useEffect(() => {
    const opts = {
      layout: {
        background: { type: ColorType.Solid, color: "transparent" },
        textColor: activeTheme.muted,
      },
      grid: {
        vertLines: { color: activeTheme.chartGrid },
        horzLines: { color: activeTheme.chartGrid },
      },
      rightPriceScale: { borderColor: activeTheme.border },
      timeScale: { borderColor: activeTheme.border },
    };
    if (chartRef.current) chartRef.current.applyOptions(opts);
    if (oscChartRef.current) oscChartRef.current.applyOptions(opts);
  }, [activeTheme]);

  // Create & manage main Lightweight Chart
  useEffect(() => {
    const container = mainContainerRef.current;
    if (!container) return;

    const chart = createChart(container, {
      layout: {
        attributionLogo: false,
        background: { type: ColorType.Solid, color: "transparent" },
        textColor: activeTheme.muted,
        fontSize: 11,
      },
      grid: {
        vertLines: { color: activeTheme.chartGrid },
        horzLines: { color: activeTheme.chartGrid },
      },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: { color: activeTheme.muted, labelBackgroundColor: activeTheme.accent },
        horzLine: { color: activeTheme.muted, labelBackgroundColor: activeTheme.accent },
      },
      rightPriceScale: {
        borderColor: activeTheme.border,
        scaleMargins: { top: 0.1, bottom: 0.18 },
      },
      timeScale: {
        borderColor: activeTheme.border,
        timeVisible: true,
        secondsVisible: false,
        rightOffset: 6,
      },
      autoSize: true,
    });

    chartRef.current = chart;

    const volumeSeries = chart.addHistogramSeries({
      priceFormat: { type: "volume" },
      priceScaleId: "",
      lastValueVisible: false,
      priceLineVisible: false,
    });
    volumeSeries.priceScale().applyOptions({
      scaleMargins: { top: 0.84, bottom: 0 },
    });
    volumeSeriesRef.current = volumeSeries;

    const rangeHandler = () => {
      setDrawTick((t) => t + 1);
      if (oscChartRef.current) {
        const range = chart.timeScale().getVisibleLogicalRange();
        if (range) {
          oscChartRef.current.timeScale().setVisibleLogicalRange(range);
        }
      }
    };
    chart.timeScale().subscribeVisibleLogicalRangeChange(rangeHandler);

    chart.subscribeCrosshairMove((param) => {
      if (!param.time || !mainSeriesRef.current) {
        setHoverCandle(null);
        return;
      }
      const d = param.seriesData.get(mainSeriesRef.current) as
        | CandlestickData
        | LineData
        | undefined;
      const tNum = Number(param.time);
      const matched = candlesRef.current.find((c) => c.time === tNum);
      const vol = matched?.volume ?? 0;
      if (d && "open" in d) {
        setHoverCandle({
          time: tNum,
          open: d.open,
          high: d.high,
          low: d.low,
          close: d.close,
          volume: vol,
        });
      } else if (d && "value" in d) {
        setHoverCandle({
          time: tNum,
          open: d.value,
          high: d.value,
          low: d.value,
          close: d.value,
          volume: vol,
        });
      }
    });

    return () => {
      chart.timeScale().unsubscribeVisibleLogicalRangeChange(rangeHandler);
      chart.remove();
      chartRef.current = null;
      mainSeriesRef.current = null;
      volumeSeriesRef.current = null;
      overlaySeriesRef.current = [];
    };
  }, []);

  // Build main series when chartType changes
  useEffect(() => {
    const chart = chartRef.current;
    if (!chart) return;

    if (mainSeriesRef.current) {
      chart.removeSeries(mainSeriesRef.current);
      mainSeriesRef.current = null;
    }

    if (pane.chartType === "candlestick" || pane.chartType === "hollow") {
      const hollow = pane.chartType === "hollow";
      mainSeriesRef.current = chart.addCandlestickSeries({
        upColor: hollow ? "transparent" : "#089981",
        downColor: "#f23645",
        borderUpColor: "#089981",
        borderDownColor: "#f23645",
        wickUpColor: "#089981",
        wickDownColor: "#f23645",
      });
    } else if (pane.chartType === "line") {
      mainSeriesRef.current = chart.addLineSeries({
        color: "#2962ff",
        lineWidth: 2,
      });
    } else {
      mainSeriesRef.current = chart.addAreaSeries({
        lineColor: "#2962ff",
        topColor: "rgba(41, 98, 255, 0.35)",
        bottomColor: "rgba(41, 98, 255, 0.02)",
        lineWidth: 2,
      });
    }
  }, [pane.chartType]);

  // Update main series data & overlay indicators (SMA, EMA, BB, VWAP)
  useEffect(() => {
    const chart = chartRef.current;
    const mainSeries = mainSeriesRef.current;
    const volumeSeries = volumeSeriesRef.current;
    if (!chart || !mainSeries || candles.length === 0) return;

    if (pane.chartType === "candlestick" || pane.chartType === "hollow") {
      (mainSeries as ISeriesApi<"Candlestick">).setData(
        candles.map((c) => ({
          time: c.time as UTCTimestamp,
          open: c.open,
          high: c.high,
          low: c.low,
          close: c.close,
        }))
      );
    } else {
      (mainSeries as ISeriesApi<"Line">).setData(
        candles.map((c) => ({
          time: c.time as UTCTimestamp,
          value: c.close,
        }))
      );
    }

    if (volumeSeries) {
      volumeSeries.setData(
        candles.map((c) => ({
          time: c.time as UTCTimestamp,
          value: c.volume,
          color:
            c.close >= c.open
              ? "rgba(8, 153, 129, 0.25)"
              : "rgba(242, 54, 69, 0.25)",
        }))
      );
    }

    // Remove previous overlay series
    for (const s of overlaySeriesRef.current) {
      try {
        chart.removeSeries(s);
      } catch {
        // ignore
      }
    }
    overlaySeriesRef.current = [];

    // Add unlimited overlay indicators
    for (const ind of pane.indicators) {
      if (!ind.visible) continue;
      if (ind.type === "SMA") {
        const s = chart.addLineSeries({
          color: ind.color,
          lineWidth: 1,
          priceLineVisible: false,
          lastValueVisible: false,
        });
        s.setData(
          calculateSMA(candles, ind.period).map((p) => ({
            time: p.time as UTCTimestamp,
            value: p.value,
          }))
        );
        overlaySeriesRef.current.push(s);
      } else if (ind.type === "EMA") {
        const s = chart.addLineSeries({
          color: ind.color,
          lineWidth: 1,
          priceLineVisible: false,
          lastValueVisible: false,
        });
        s.setData(
          calculateEMA(candles, ind.period).map((p) => ({
            time: p.time as UTCTimestamp,
            value: p.value,
          }))
        );
        overlaySeriesRef.current.push(s);
      } else if (ind.type === "VWAP") {
        const s = chart.addLineSeries({
          color: ind.color,
          lineWidth: 2,
          priceLineVisible: false,
          lastValueVisible: false,
        });
        s.setData(
          calculateVWAP(candles).map((p) => ({
            time: p.time as UTCTimestamp,
            value: p.value,
          }))
        );
        overlaySeriesRef.current.push(s);
      } else if (ind.type === "BB") {
        const bb = calculateBollingerBands(candles, ind.period, 2);
        const upper = chart.addLineSeries({
          color: ind.color,
          lineWidth: 1,
          priceLineVisible: false,
          lastValueVisible: false,
        });
        const mid = chart.addLineSeries({
          color: "#787b86",
          lineWidth: 1,
          lineStyle: 2,
          priceLineVisible: false,
          lastValueVisible: false,
        });
        const lower = chart.addLineSeries({
          color: ind.color,
          lineWidth: 1,
          priceLineVisible: false,
          lastValueVisible: false,
        });
        upper.setData(bb.upper.map((p) => ({ time: p.time as UTCTimestamp, value: p.value })));
        mid.setData(bb.middle.map((p) => ({ time: p.time as UTCTimestamp, value: p.value })));
        lower.setData(bb.lower.map((p) => ({ time: p.time as UTCTimestamp, value: p.value })));
        overlaySeriesRef.current.push(upper, mid, lower);
      }
    }

    setDrawTick((t) => t + 1);
  }, [candles, pane.chartType, pane.indicators]);

  // Manage Oscillator Sub-Chart (RSI / MACD)
  useEffect(() => {
    const container = oscContainerRef.current;
    if (!hasOscillator || !container || candles.length === 0) {
      if (oscChartRef.current) {
        oscChartRef.current.remove();
        oscChartRef.current = null;
      }
      return;
    }

    const oscChart = createChart(container, {
      layout: {
        attributionLogo: false,
        background: { type: ColorType.Solid, color: activeTheme.bg },
        textColor: activeTheme.muted,
        fontSize: 10,
      },
      grid: {
        vertLines: { color: activeTheme.chartGrid },
        horzLines: { color: activeTheme.chartGrid },
      },
      rightPriceScale: { borderColor: activeTheme.border },
      timeScale: { borderColor: activeTheme.border, visible: false },
      autoSize: true,
    });
    oscChartRef.current = oscChart;

    const rsiInd = pane.indicators.find((i) => i.type === "RSI" && i.visible);
    const macdInd = pane.indicators.find((i) => i.type === "MACD" && i.visible);

    if (rsiInd) {
      const rsiSeries = oscChart.addLineSeries({
        color: rsiInd.color,
        lineWidth: 2,
      });
      rsiSeries.setData(
        calculateRSI(candles, rsiInd.period).map((p) => ({
          time: p.time as UTCTimestamp,
          value: p.value,
        }))
      );
      rsiSeries.createPriceLine({ price: 70, color: "#f23645", lineWidth: 1, lineStyle: 2, axisLabelVisible: false, title: "" });
      rsiSeries.createPriceLine({ price: 30, color: "#089981", lineWidth: 1, lineStyle: 2, axisLabelVisible: false, title: "" });
    }

    if (macdInd) {
      const macd = calculateMACD(candles);
      const hist = oscChart.addHistogramSeries({});
      hist.setData(
        macd.histogram.map((h) => ({
          time: h.time as UTCTimestamp,
          value: h.value,
          color: h.color,
        }))
      );
      const macdLine = oscChart.addLineSeries({
        color: "#2962ff",
        lineWidth: 1,
        priceLineVisible: false,
      });
      macdLine.setData(
        macd.macd.map((p) => ({ time: p.time as UTCTimestamp, value: p.value }))
      );
      const sigLine = oscChart.addLineSeries({
        color: "#f59e0b",
        lineWidth: 1,
        priceLineVisible: false,
      });
      sigLine.setData(
        macd.signal.map((p) => ({ time: p.time as UTCTimestamp, value: p.value }))
      );
    }

    if (chartRef.current) {
      const range = chartRef.current.timeScale().getVisibleLogicalRange();
      if (range) oscChart.timeScale().setVisibleLogicalRange(range);
    }

    return () => {
      oscChart.remove();
      oscChartRef.current = null;
    };
  }, [hasOscillator, candles, pane.indicators]);

  // Coordinate helpers for SVG Drawing Overlay
  const pointToCoords = useCallback(
    (pt: DrawingPoint): { x: number; y: number } | null => {
      const chart = chartRef.current;
      const series = mainSeriesRef.current;
      if (!chart || !series) return null;
      const x = chart.timeScale().timeToCoordinate(pt.time as UTCTimestamp);
      const y = series.priceToCoordinate(pt.price);
      if (x === null || y === null) return null;
      return { x, y };
    },
    []
  );

  const clientPosToPoint = useCallback(
    (clientX: number, clientY: number): DrawingPoint | null => {
      const chart = chartRef.current;
      const series = mainSeriesRef.current;
      const el = mainContainerRef.current;
      if (!chart || !series || !el) return null;

      const rect = el.getBoundingClientRect();
      const x = clientX - rect.left;
      const y = clientY - rect.top;

      const time = chart.timeScale().coordinateToTime(x);
      const price = series.coordinateToPrice(y);
      if (time === null || price === null) return null;
      return { time: Number(time), price };
    },
    []
  );

  const handleOverlayClick = (e: React.MouseEvent<SVGSVGElement>) => {
    setActivePaneId(pane.id);
    if (activeDrawingTool === "cursor") return;

    const pt = clientPosToPoint(e.clientX, e.clientY);
    if (!pt) return;

    if (activeDrawingTool === "hline") {
      addDrawingToPane(pane.id, {
        id: `draw-${Date.now()}`,
        tool: "hline",
        points: [pt],
        color: "#f59e0b",
      });
      setActiveDrawingTool("cursor");
      return;
    }

    if (!pendingPoint) {
      setPendingPoint(pt);
    } else {
      const colorMap: Record<string, string> = {
        trendline: "#2962ff",
        fib: "#a855f7",
        measure: "#06b6d4",
      };
      addDrawingToPane(pane.id, {
        id: `draw-${Date.now()}`,
        tool: activeDrawingTool,
        points: [pendingPoint, pt],
        color: colorMap[activeDrawingTool] ?? "#2962ff",
      });
      setPendingPoint(null);
      setMousePoint(null);
      setActiveDrawingTool("cursor");
    }
  };

  const lastCandle = candles[candles.length - 1];
  const prevCandle = candles[candles.length - 2];
  const displayCandle = hoverCandle ?? lastCandle;
  const fallbackChangePct =
    lastCandle && prevCandle && prevCandle.close > 0
      ? ((lastCandle.close - prevCandle.close) / prevCandle.close) * 100
      : 0;
  const displayPrice = liveQuote?.price ?? lastCandle?.close ?? 0;
  const priceChangePct = liveQuote ? liveQuote.changePercent : fallbackChangePct;
  const displayCurrency = liveQuote?.currency ?? "";

  const candleDeltaPct =
    displayCandle && displayCandle.open > 0
      ? ((displayCandle.close - displayCandle.open) / displayCandle.open) * 100
      : 0;
  const candleUp = displayCandle ? displayCandle.close >= displayCandle.open : true;
  const fmtPx = (v: number) => v.toFixed(v < 5 ? 4 : 2);
  const fmtVol = (v: number) => {
    if (v >= 1e9) return `${(v / 1e9).toFixed(2)}B`;
    if (v >= 1e6) return `${(v / 1e6).toFixed(2)}M`;
    if (v >= 1e3) return `${(v / 1e3).toFixed(1)}K`;
    return v > 0 ? v.toFixed(0) : "—";
  };

  const canOpenCompany =
    !pane.symbol.toUpperCase().endsWith("USDT") &&
    !pane.symbol.toUpperCase().endsWith("USDC") &&
    !pane.symbol.toUpperCase().includes("=X") &&
    !pane.symbol.toUpperCase().includes("=F") &&
    !pane.symbol.startsWith("^");

  return (
    <div
      onMouseDown={() => setActivePaneId(pane.id)}
      style={{
        borderColor: isActive ? hexToRgba(brandColor, 0.75) : undefined,
      }}
      className={`relative flex flex-col rounded-2xl bg-[var(--oc-bg)] overflow-hidden border transition-colors ${
        isActive ? "" : "border-[var(--oc-border)]"
      }`}
    >
      {/* Subtle Brand Top Accent Line */}
      <div
        className="h-[2px] w-full shrink-0"
        style={{
          background: `linear-gradient(90deg, ${brandColor}, ${hexToRgba(
            brandColor,
            0.2
          )}, transparent)`,
        }}
      />

      {/* Pane Top Legend Overlay */}
      <div
        className="px-3.5 py-2 bg-[var(--oc-surface)] border-b border-[var(--oc-border)] flex flex-wrap items-center justify-between gap-2 text-xs z-10"
        style={{
          backgroundImage: `linear-gradient(90deg, ${hexToRgba(
            brandColor,
            0.09
          )}, transparent 45%)`,
        }}
      >
        <div className="flex items-center gap-2 min-w-0">
          {companyMeta?.logoUrl && (
            <img
              src={companyMeta.logoUrl}
              alt={resolvedName}
              className="w-6 h-6 rounded-lg object-contain bg-[var(--oc-elevated)] p-0.5 border border-[var(--oc-border)] shrink-0"
            />
          )}
          <span className="font-mono font-bold text-sm text-[var(--oc-text)]">
            {pane.symbol}
          </span>
          {resolvedName && resolvedName.toUpperCase() !== pane.symbol.toUpperCase() && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                if (canOpenCompany) openCompanyDashboard(pane.symbol, resolvedName);
              }}
              title={canOpenCompany ? (isNl ? "Open bedrijfsdashboard" : "Open company dashboard") : resolvedName}
              className={`inline-flex items-center gap-1 text-xs font-medium text-[var(--oc-muted)] truncate max-w-[200px] ${
                canOpenCompany ? "hover:text-[var(--oc-accent)] cursor-pointer transition" : "cursor-default"
              }`}
            >
              <span className="truncate">{resolvedName}</span>
              {canOpenCompany && <ArrowUpRight className="w-3 h-3 shrink-0" />}
            </button>
          )}
          {companyMeta?.sector && (
            <span
              className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium border shrink-0"
              style={{
                backgroundColor: hexToRgba(brandColor, 0.12),
                borderColor: hexToRgba(brandColor, 0.35),
                color: brandColor,
              }}
            >
              {translateSector(companyMeta.sector, language)}
            </span>
          )}
          <span className="text-[11px] px-2 py-0.5 rounded-full bg-[var(--oc-elevated)] text-[var(--oc-muted)] font-mono shrink-0">
            {pane.timeframe}
          </span>
          {displayPrice > 0 && (
            <span
              className={`font-mono font-semibold shrink-0 flex items-center gap-1 ${
                priceChangePct >= 0 ? "text-[#089981]" : "text-[#f23645]"
              }`}
            >
              <span>
                {fmtPx(displayPrice)}
                {displayCurrency ? ` ${displayCurrency}` : ""}
              </span>
              <span className="text-[11px] px-1.5 py-0.5 rounded-full bg-current/10">
                {priceChangePct >= 0 ? "+" : ""}
                {priceChangePct.toFixed(2)}%
                {liveQuote ? (isNl ? " vandaag" : " today") : ""}
              </span>
            </span>
          )}
        </div>

        {displayCandle && (
          <div className="hidden md:flex items-center gap-2.5 font-mono text-[11px]">
            <span className="text-[var(--oc-muted)]">
              O <span className={candleUp ? "text-[#089981]" : "text-[#f23645]"}>{fmtPx(displayCandle.open)}</span>
            </span>
            <span className="text-[var(--oc-muted)]">
              H <span className={candleUp ? "text-[#089981]" : "text-[#f23645]"}>{fmtPx(displayCandle.high)}</span>
            </span>
            <span className="text-[var(--oc-muted)]">
              L <span className={candleUp ? "text-[#089981]" : "text-[#f23645]"}>{fmtPx(displayCandle.low)}</span>
            </span>
            <span className="text-[var(--oc-muted)]">
              C <span className={candleUp ? "text-[#089981]" : "text-[#f23645]"}>{fmtPx(displayCandle.close)}</span>
            </span>
            <span className={`font-semibold ${candleUp ? "text-[#089981]" : "text-[#f23645]"}`}>
              {candleDeltaPct >= 0 ? "+" : ""}
              {candleDeltaPct.toFixed(2)}%
            </span>
            {displayCandle.volume > 0 && (
              <span className="text-[var(--oc-muted)]">
                Vol <span className="text-[var(--oc-text)]">{fmtVol(displayCandle.volume)}</span>
              </span>
            )}
          </div>
        )}
      </div>

      {/* Active Indicator Pills */}
      {pane.indicators.length > 0 && (
        <div className="absolute left-3 top-11 z-10 flex flex-wrap gap-1.5 pointer-events-auto">
          {pane.indicators.map((ind) => (
            <span
              key={ind.id}
              className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[var(--oc-surface)]/90 backdrop-blur-sm border border-[var(--oc-border)] text-[10px] font-mono text-[var(--oc-text)]"
            >
              <span
                className="w-1.5 h-1.5 rounded-full"
                style={{ backgroundColor: ind.color }}
              />
              {ind.type}
              {ind.type !== "VWAP" && ind.type !== "MACD" ? `(${ind.period})` : ""}
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  removeIndicatorFromPane(pane.id, ind.id);
                }}
                className="text-[var(--oc-muted)] hover:text-[#f23645] ml-0.5"
              >
                <X className="w-2.5 h-2.5" />
              </button>
            </span>
          ))}
        </div>
      )}

      {/* Main Chart + Drawing SVG Overlay */}
      <div className="relative flex-1 min-h-0 overflow-hidden">
        {/* Ambient Brand Color Glow */}
        <div
          className="absolute inset-0 pointer-events-none select-none"
          style={{
            background: `radial-gradient(ellipse at 28% 18%, ${hexToRgba(
              brandColor,
              0.11
            )}, transparent 62%), radial-gradient(ellipse at 78% 75%, ${hexToRgba(
              brandColor,
              0.06
            )}, transparent 55%)`,
          }}
        />

        {/* Subtle Company Logo / Ticker Watermark Behind Candles */}
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none select-none overflow-hidden">
          {companyMeta?.logoUrl ? (
            <img
              src={companyMeta.logoUrl}
              alt=""
              className="w-56 h-56 sm:w-72 sm:h-72 object-contain opacity-[0.055] grayscale-[25%]"
            />
          ) : (
            <span
              className="font-mono font-black text-6xl sm:text-8xl tracking-tighter opacity-[0.035]"
              style={{ color: brandColor }}
            >
              {pane.symbol}
            </span>
          )}
        </div>

        <div ref={mainContainerRef} className="relative w-full h-full z-[1]" />

        {/* Interactive SVG Drawing Layer */}
        <svg
          onClick={handleOverlayClick}
          onMouseMove={(e) => {
            if (pendingPoint && activeDrawingTool !== "cursor") {
              setMousePoint(clientPosToPoint(e.clientX, e.clientY));
            }
          }}
          className={`absolute inset-0 w-full h-full z-10 ${
            activeDrawingTool === "cursor"
              ? "pointer-events-none"
              : "pointer-events-auto cursor-crosshair"
          }`}
        >
          {pane.drawings.map((d) => {
            if (d.tool === "hline" && d.points[0]) {
              const series = mainSeriesRef.current;
              const y = series?.priceToCoordinate(d.points[0].price);
              if (y === null || y === undefined) return null;
              return (
                <g key={d.id}>
                  <line
                    x1={0}
                    y1={y}
                    x2="100%"
                    y2={y}
                    stroke={d.color}
                    strokeWidth={1.5}
                    strokeDasharray="5 3"
                  />
                  <text
                    x={8}
                    y={y - 4}
                    fill={d.color}
                    fontSize={10}
                    fontFamily="monospace"
                  >
                    {d.label ? `${d.label} ` : ""}
                    {d.points[0].price.toFixed(2)}
                  </text>
                </g>
              );
            }

            if (
              (d.tool === "trendline" || d.tool === "measure") &&
              d.points.length >= 2
            ) {
              const p1 = pointToCoords(d.points[0]);
              const p2 = pointToCoords(d.points[1]);
              if (!p1 || !p2) return null;
              const diff = d.points[1].price - d.points[0].price;
              const pct =
                d.points[0].price > 0
                  ? (diff / d.points[0].price) * 100
                  : 0;
              return (
                <g key={d.id}>
                  <line
                    x1={p1.x}
                    y1={p1.y}
                    x2={p2.x}
                    y2={p2.y}
                    stroke={d.color}
                    strokeWidth={2}
                  />
                  <circle cx={p1.x} cy={p1.y} r={3} fill={d.color} />
                  <circle cx={p2.x} cy={p2.y} r={3} fill={d.color} />
                  {d.tool === "measure" && (
                    <text
                      x={(p1.x + p2.x) / 2}
                      y={(p1.y + p2.y) / 2 - 6}
                      fill="#fff"
                      fontSize={11}
                      fontFamily="monospace"
                    >
                      {diff >= 0 ? "+" : ""}
                      {diff.toFixed(2)} ({pct >= 0 ? "+" : ""}
                      {pct.toFixed(2)}%)
                    </text>
                  )}
                </g>
              );
            }

            if (d.tool === "fib" && d.points.length >= 2) {
              const p1 = pointToCoords(d.points[0]);
              const p2 = pointToCoords(d.points[1]);
              const series = mainSeriesRef.current;
              if (!p1 || !p2 || !series) return null;
              const minX = Math.min(p1.x, p2.x);
              const maxX = Math.max(p1.x, p2.x, minX + 120);
              const highPrice = d.points[0].price;
              const lowPrice = d.points[1].price;
              const span = highPrice - lowPrice;
              return (
                <g key={d.id}>
                  {FIB_LEVELS.map((lvl) => {
                    const priceAtLvl = highPrice - span * lvl;
                    const y = series.priceToCoordinate(priceAtLvl);
                    if (y === null) return null;
                    return (
                      <g key={lvl}>
                        <line
                          x1={minX}
                          y1={y}
                          x2={maxX}
                          y2={y}
                          stroke={d.color}
                          strokeWidth={1}
                          strokeOpacity={0.8}
                        />
                        <text
                          x={minX + 4}
                          y={y - 3}
                          fill={d.color}
                          fontSize={10}
                          fontFamily="monospace"
                        >
                          {(lvl * 100).toFixed(1)}% ({priceAtLvl.toFixed(2)})
                        </text>
                      </g>
                    );
                  })}
                </g>
              );
            }

            return null;
          })}

          {/* Preview while drawing */}
          {pendingPoint && mousePoint && (() => {
            const p1 = pointToCoords(pendingPoint);
            const p2 = pointToCoords(mousePoint);
            if (!p1 || !p2) return null;
            return (
              <line
                x1={p1.x}
                y1={p1.y}
                x2={p2.x}
                y2={p2.y}
                stroke="#60a5fa"
                strokeWidth={1.5}
                strokeDasharray="4 4"
              />
            );
          })()}
        </svg>

        {loading && (
          <div className="absolute inset-0 bg-[#0b0e14]/70 flex items-center justify-center z-20">
            <div className="text-xs font-mono text-[#787b86] animate-pulse">
              Marktdata laden voor {pane.symbol}...
            </div>
          </div>
        )}

        {error && (
          <div className="absolute inset-0 bg-[#0b0e14]/85 flex items-center justify-center z-20 p-4 text-center">
            <div className="max-w-xs text-xs text-[#f23645] bg-[#1e222d] border border-[#f23645]/40 rounded p-3">
              {error}
            </div>
          </div>
        )}
      </div>

      {/* Optional RSI / MACD Sub-chart */}
      {hasOscillator && (
        <div
          ref={oscContainerRef}
          className="h-32 border-t border-[#2a2e39] shrink-0"
        />
      )}
    </div>
  );
};
