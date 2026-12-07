import { create } from "zustand";
import {
  AIAnalysisResult,
  AISettings,
  Candle,
  ChartPaneConfig,
  ChartType,
  DrawingItem,
  DrawingTool,
  IndicatorConfig,
  IndicatorType,
  LayoutMode,
  PortfolioHolding,
  PriceAlert,
  Timeframe,
  WatchlistFolder,
  WatchlistItem,
} from "../types/market";
import { detectAssetClass } from "../services/marketData";
import { applyThemeToDocument, ThemeId } from "../utils/themes";
import { Language } from "../utils/i18n";

export type RightPanelTab = "watchlist" | "news" | "alerts" | "ai";
export type ActiveView = "home" | "terminal" | "settings" | "portfolio" | "worldmap" | "watchlist";
export type UpdateChannel = "main" | "beta";

const DEFAULT_PANES: ChartPaneConfig[] = [
  {
    id: "pane-1",
    symbol: "BTCUSDT",
    name: "Bitcoin / USDT",
    assetClass: "crypto",
    timeframe: "15m",
    chartType: "candlestick",
    indicators: [
      { id: "ind-ema20", type: "EMA", period: 20, color: "#2962ff", visible: true },
      { id: "ind-ema50", type: "EMA", period: 50, color: "#f59e0b", visible: true },
    ],
    drawings: [],
  },
  {
    id: "pane-2",
    symbol: "NVDA",
    name: "NVIDIA Corp.",
    assetClass: "stocks",
    timeframe: "1h",
    chartType: "candlestick",
    indicators: [
      { id: "ind-sma20", type: "SMA", period: 20, color: "#a855f7", visible: true },
    ],
    drawings: [],
  },
  {
    id: "pane-3",
    symbol: "EURUSD=X",
    name: "EUR / USD",
    assetClass: "forex",
    timeframe: "1h",
    chartType: "candlestick",
    indicators: [],
    drawings: [],
  },
  {
    id: "pane-4",
    symbol: "GC=F",
    name: "Gold Futures",
    assetClass: "commodities",
    timeframe: "1d",
    chartType: "candlestick",
    indicators: [],
    drawings: [],
  },
];

const DEFAULT_AI_SETTINGS: AISettings = {
  provider: "local",
  apiUrl: "https://api.openai.com/v1",
  apiKey: "",
  model: "gpt-4o-mini",
};

function loadFromStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function saveToStorage(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore quota errors
  }
}

export interface AlertToast {
  id: string;
  message: string;
  timestamp: number;
}

interface TerminalState {
  activeView: ActiveView;
  previousView: "home" | "terminal";
  settingsOrigin: { x: number; y: number } | null;
  portfolioOrigin: { x: number; y: number } | null;
  theme: ThemeId;
  language: Language;
  updateChannel: UpdateChannel;
  layout: LayoutMode;
  panes: ChartPaneConfig[];
  activePaneId: string;
  watchlist: WatchlistItem[];
  watchlistFolders: WatchlistFolder[];
  activeFolderId: string | null;
  portfolio: PortfolioHolding[];
  alerts: PriceAlert[];
  toasts: AlertToast[];
  activeDrawingTool: DrawingTool;
  rightPanelTab: RightPanelTab;
  showRightPanel: boolean;
  showSettingsModal: boolean;
  aiSettings: AISettings;
  latestCandlesByPane: Record<string, Candle[]>;
  aiAnalysis: AIAnalysisResult | null;

  setActiveView: (view: ActiveView) => void;
  setTheme: (theme: ThemeId) => void;
  setLanguage: (lang: Language) => void;
  setUpdateChannel: (channel: UpdateChannel) => void;
  openSettings: (origin?: { x: number; y: number }) => void;
  closeSettings: () => void;
  openPortfolio: (origin?: { x: number; y: number }) => void;
  closePortfolio: () => void;
  openWorldMap: () => void;
  closeWorldMap: () => void;
  openWatchlist: () => void;
  closeWatchlist: () => void;
  addPortfolioHolding: (symbol: string, name: string, quantity: number, avgPrice: number) => void;
  removePortfolioHolding: (id: string) => void;
  setLayout: (layout: LayoutMode) => void;
  setActivePaneId: (id: string) => void;
  setActiveSymbol: (symbol: string, name?: string) => void;
  setActiveTimeframe: (tf: Timeframe) => void;
  setActiveChartType: (ct: ChartType) => void;

  addIndicatorToActivePane: (type: IndicatorType, period: number, color: string) => void;
  removeIndicatorFromPane: (paneId: string, indicatorId: string) => void;

  setActiveDrawingTool: (tool: DrawingTool) => void;
  addDrawingToPane: (paneId: string, drawing: DrawingItem) => void;
  clearDrawingsOnActivePane: () => void;

  addWatchlistSymbol: (symbol: string, name?: string) => void;
  removeWatchlistSymbol: (symbol: string) => void;
  updateWatchlistPrices: (quotes: Array<{ symbol: string; price: number; changePercent: number }>) => void;

  createWatchlistFolder: (name: string) => void;
  deleteWatchlistFolder: (folderId: string) => void;
  setActiveFolderId: (folderId: string) => void;
  addSymbolToFolder: (folderId: string, symbol: string, name: string, addedPrice?: number) => void;
  removeSymbolFromFolder: (folderId: string, symbol: string) => void;

  addAlert: (symbol: string, condition: "above" | "below", targetPrice: number, note?: string) => void;
  removeAlert: (id: string) => void;
  checkAlertsForPrice: (symbol: string, price: number) => void;
  dismissToast: (id: string) => void;

  setRightPanelTab: (tab: RightPanelTab) => void;
  toggleRightPanel: () => void;
  setShowSettingsModal: (show: boolean) => void;
  updateAISettings: (settings: Partial<AISettings>) => void;
  setPaneCandles: (paneId: string, candles: Candle[]) => void;
  setAIAnalysis: (result: AIAnalysisResult | null) => void;
}

function playAlertChime() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(1320, ctx.currentTime + 0.12);
    gain.gain.setValueAtTime(0.15, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.35);
  } catch {
    // audio context blocked or unavailable
  }
}

const initialTheme = loadFromStorage<ThemeId>("omnichart_theme", "navy");
const initialLanguage = loadFromStorage<Language>("omnichart_language", "nl");
const initialChannel = loadFromStorage<UpdateChannel>("omnichart_channel", "beta");
applyThemeToDocument(initialTheme);

const initialFolders = loadFromStorage<WatchlistFolder[]>("omnichart_watchlists_v2", []);
const flattenFolders = (folders: WatchlistFolder[]): WatchlistItem[] => {
  const seen = new Set<string>();
  const out: WatchlistItem[] = [];
  for (const f of folders) {
    for (const item of f.items) {
      if (!seen.has(item.symbol)) {
        seen.add(item.symbol);
        out.push(item);
      }
    }
  }
  return out;
};

export const useTerminalStore = create<TerminalState>((set, get) => ({
  activeView: "home",
  previousView: "home",
  settingsOrigin: null,
  portfolioOrigin: null,
  theme: initialTheme,
  language: initialLanguage,
  updateChannel: initialChannel,
  layout: loadFromStorage<LayoutMode>("omnichart_layout", "1"),
  panes: loadFromStorage<ChartPaneConfig[]>("omnichart_panes", DEFAULT_PANES),
  activePaneId: "pane-1",
  watchlist: flattenFolders(initialFolders),
  watchlistFolders: initialFolders,
  activeFolderId: initialFolders[0]?.id ?? null,
  portfolio: loadFromStorage<PortfolioHolding[]>("omnichart_portfolio", []),
  alerts: loadFromStorage<PriceAlert[]>("omnichart_alerts", []),
  toasts: [],
  activeDrawingTool: "cursor",
  rightPanelTab: "watchlist",
  showRightPanel: true,
  showSettingsModal: false,
  aiSettings: loadFromStorage<AISettings>("omnichart_ai_settings", DEFAULT_AI_SETTINGS),
  latestCandlesByPane: {},
  aiAnalysis: null,

  setActiveView: (activeView) => set({ activeView }),

  setTheme: (theme) => {
    saveToStorage("omnichart_theme", theme);
    applyThemeToDocument(theme);
    set({ theme });
  },

  setLanguage: (language) => {
    saveToStorage("omnichart_language", language);
    set({ language });
  },

  setUpdateChannel: (updateChannel) => {
    saveToStorage("omnichart_channel", updateChannel);
    set({ updateChannel });
  },

  openSettings: (origin) => {
    const cur = get().activeView;
    set({
      previousView:
        cur === "settings" || cur === "portfolio" || cur === "worldmap" || cur === "watchlist"
          ? get().previousView
          : cur,
      settingsOrigin: origin ?? {
        x: typeof window !== "undefined" ? window.innerWidth - 180 : 1200,
        y: 40,
      },
      activeView: "settings",
    });
  },

  closeSettings: () => {
    set({ activeView: get().previousView });
  },

  openPortfolio: (origin) => {
    const cur = get().activeView;
    set({
      previousView:
        cur === "portfolio" || cur === "settings" || cur === "worldmap" || cur === "watchlist"
          ? get().previousView
          : cur,
      portfolioOrigin: origin ?? {
        x: typeof window !== "undefined" ? window.innerWidth / 2 : 960,
        y: 360,
      },
      activeView: "portfolio",
    });
  },

  closePortfolio: () => {
    set({ activeView: get().previousView });
  },

  openWorldMap: () => {
    const cur = get().activeView;
    set({
      previousView:
        cur === "portfolio" || cur === "settings" || cur === "worldmap" || cur === "watchlist"
          ? get().previousView
          : cur,
      activeView: "worldmap",
    });
  },

  closeWorldMap: () => {
    set({ activeView: get().previousView });
  },

  openWatchlist: () => {
    const cur = get().activeView;
    set({
      previousView:
        cur === "portfolio" || cur === "settings" || cur === "worldmap" || cur === "watchlist"
          ? get().previousView
          : cur,
      activeView: "watchlist",
    });
  },

  closeWatchlist: () => {
    set({ activeView: get().previousView });
  },

  addPortfolioHolding: (symbol, name, quantity, avgPrice) => {
    const holding: PortfolioHolding = {
      id: `pos-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      symbol: symbol.trim().toUpperCase(),
      name: name.trim() || symbol.trim().toUpperCase(),
      quantity,
      avgPrice,
      createdAt: Date.now(),
    };
    const next = [holding, ...get().portfolio];
    saveToStorage("omnichart_portfolio", next);
    set({ portfolio: next });
  },

  removePortfolioHolding: (id) => {
    const next = get().portfolio.filter((p) => p.id !== id);
    saveToStorage("omnichart_portfolio", next);
    set({ portfolio: next });
  },

  setLayout: (layout) => {
    saveToStorage("omnichart_layout", layout);
    set({ layout });
  },

  setActivePaneId: (id) => set({ activePaneId: id }),

  setActiveSymbol: (symbol, name) => {
    const clean = symbol.trim().toUpperCase();
    if (!clean) return;
    const assetClass = detectAssetClass(clean);
    const panes = get().panes.map((p) =>
      p.id === get().activePaneId
        ? {
            ...p,
            symbol: clean,
            name: name || clean,
            assetClass,
            drawings: [],
          }
        : p
    );
    saveToStorage("omnichart_panes", panes);
    set({ panes });
  },

  setActiveTimeframe: (timeframe) => {
    const panes = get().panes.map((p) =>
      p.id === get().activePaneId ? { ...p, timeframe } : p
    );
    saveToStorage("omnichart_panes", panes);
    set({ panes });
  },

  setActiveChartType: (chartType) => {
    const panes = get().panes.map((p) =>
      p.id === get().activePaneId ? { ...p, chartType } : p
    );
    saveToStorage("omnichart_panes", panes);
    set({ panes });
  },

  addIndicatorToActivePane: (type, period, color) => {
    const newInd: IndicatorConfig = {
      id: `ind-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      type,
      period,
      color,
      visible: true,
    };
    const panes = get().panes.map((p) =>
      p.id === get().activePaneId
        ? { ...p, indicators: [...p.indicators, newInd] }
        : p
    );
    saveToStorage("omnichart_panes", panes);
    set({ panes });
  },

  removeIndicatorFromPane: (paneId, indicatorId) => {
    const panes = get().panes.map((p) =>
      p.id === paneId
        ? { ...p, indicators: p.indicators.filter((i) => i.id !== indicatorId) }
        : p
    );
    saveToStorage("omnichart_panes", panes);
    set({ panes });
  },

  setActiveDrawingTool: (activeDrawingTool) => set({ activeDrawingTool }),

  addDrawingToPane: (paneId, drawing) => {
    const panes = get().panes.map((p) =>
      p.id === paneId ? { ...p, drawings: [...p.drawings, drawing] } : p
    );
    saveToStorage("omnichart_panes", panes);
    set({ panes });
  },

  clearDrawingsOnActivePane: () => {
    const panes = get().panes.map((p) =>
      p.id === get().activePaneId ? { ...p, drawings: [] } : p
    );
    saveToStorage("omnichart_panes", panes);
    set({ panes });
  },

  addWatchlistSymbol: (symbol, name) => {
    const clean = symbol.trim().toUpperCase();
    if (!clean) return;
    let folders = get().watchlistFolders;
    if (folders.length === 0) {
      const f: WatchlistFolder = {
        id: `folder-${Date.now()}`,
        name: "Watchlist",
        items: [],
        createdAt: Date.now(),
      };
      folders = [f];
    }
    const targetId = get().activeFolderId ?? folders[0].id;
    const nextFolders = folders.map((f) => {
      if (f.id !== targetId) return f;
      if (f.items.some((w) => w.symbol === clean)) return f;
      return {
        ...f,
        items: [
          ...f.items,
          {
            symbol: clean,
            name: name || clean,
            assetClass: detectAssetClass(clean),
            addedAt: Date.now(),
          },
        ],
      };
    });
    saveToStorage("omnichart_watchlists_v2", nextFolders);
    set({
      watchlistFolders: nextFolders,
      activeFolderId: targetId,
      watchlist: flattenFolders(nextFolders),
    });
  },

  removeWatchlistSymbol: (symbol) => {
    const nextFolders = get().watchlistFolders.map((f) => ({
      ...f,
      items: f.items.filter((w) => w.symbol !== symbol),
    }));
    saveToStorage("omnichart_watchlists_v2", nextFolders);
    set({
      watchlistFolders: nextFolders,
      watchlist: flattenFolders(nextFolders),
    });
  },

  updateWatchlistPrices: (quotes) => {
    const map = new Map(quotes.map((q) => [q.symbol.toUpperCase(), q]));
    const nextFolders = get().watchlistFolders.map((f) => ({
      ...f,
      items: f.items.map((item) => {
        const q = map.get(item.symbol.toUpperCase());
        if (!q) return item;
        return {
          ...item,
          price: q.price,
          changePercent: q.changePercent,
          addedPrice: item.addedPrice ?? q.price,
        };
      }),
    }));
    set({
      watchlistFolders: nextFolders,
      watchlist: flattenFolders(nextFolders),
    });
  },

  createWatchlistFolder: (name) => {
    const clean = name.trim();
    if (!clean) return;
    const newFolder: WatchlistFolder = {
      id: `folder-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      name: clean,
      items: [],
      createdAt: Date.now(),
    };
    const next = [...get().watchlistFolders, newFolder];
    saveToStorage("omnichart_watchlists_v2", next);
    set({
      watchlistFolders: next,
      activeFolderId: newFolder.id,
      watchlist: flattenFolders(next),
    });
  },

  deleteWatchlistFolder: (folderId) => {
    const next = get().watchlistFolders.filter((f) => f.id !== folderId);
    saveToStorage("omnichart_watchlists_v2", next);
    const nextActive =
      get().activeFolderId === folderId ? next[0]?.id ?? null : get().activeFolderId;
    set({
      watchlistFolders: next,
      activeFolderId: nextActive,
      watchlist: flattenFolders(next),
    });
  },

  setActiveFolderId: (activeFolderId) => set({ activeFolderId }),

  addSymbolToFolder: (folderId, symbol, name, addedPrice) => {
    const clean = symbol.trim().toUpperCase();
    if (!clean) return;
    const nextFolders = get().watchlistFolders.map((f) => {
      if (f.id !== folderId) return f;
      if (f.items.some((w) => w.symbol === clean)) return f;
      return {
        ...f,
        items: [
          ...f.items,
          {
            symbol: clean,
            name: name || clean,
            assetClass: detectAssetClass(clean),
            price: addedPrice,
            addedPrice,
            addedAt: Date.now(),
          },
        ],
      };
    });
    saveToStorage("omnichart_watchlists_v2", nextFolders);
    set({
      watchlistFolders: nextFolders,
      watchlist: flattenFolders(nextFolders),
    });
  },

  removeSymbolFromFolder: (folderId, symbol) => {
    const nextFolders = get().watchlistFolders.map((f) =>
      f.id === folderId
        ? { ...f, items: f.items.filter((w) => w.symbol !== symbol) }
        : f
    );
    saveToStorage("omnichart_watchlists_v2", nextFolders);
    set({
      watchlistFolders: nextFolders,
      watchlist: flattenFolders(nextFolders),
    });
  },

  addAlert: (symbol, condition, targetPrice, note) => {
    const alert: PriceAlert = {
      id: `alert-${Date.now()}`,
      symbol: symbol.trim().toUpperCase(),
      condition,
      targetPrice,
      active: true,
      triggered: false,
      createdAt: Date.now(),
      note,
    };
    const next = [alert, ...get().alerts];
    saveToStorage("omnichart_alerts", next);
    set({ alerts: next });
  },

  removeAlert: (id) => {
    const next = get().alerts.filter((a) => a.id !== id);
    saveToStorage("omnichart_alerts", next);
    set({ alerts: next });
  },

  checkAlertsForPrice: (symbol, price) => {
    const sym = symbol.toUpperCase();
    const alerts = get().alerts;
    let changed = false;
    const newToasts: AlertToast[] = [];

    const nextAlerts = alerts.map((a) => {
      if (!a.active || a.triggered || a.symbol !== sym) return a;
      const hit =
        (a.condition === "above" && price >= a.targetPrice) ||
        (a.condition === "below" && price <= a.targetPrice);
      if (hit) {
        changed = true;
        playAlertChime();
        newToasts.push({
          id: `toast-${Date.now()}-${a.id}`,
          message: `ALERT: ${a.symbol} ${
            a.condition === "above" ? "boven" : "onder"
          } ${a.targetPrice} (nu ${price.toFixed(2)})`,
          timestamp: Date.now(),
        });
        return { ...a, triggered: true, active: false };
      }
      return a;
    });

    if (changed) {
      saveToStorage("omnichart_alerts", nextAlerts);
      set({
        alerts: nextAlerts,
        toasts: [...newToasts, ...get().toasts].slice(0, 5),
      });
    }
  },

  dismissToast: (id) =>
    set({ toasts: get().toasts.filter((t) => t.id !== id) }),

  setRightPanelTab: (rightPanelTab) =>
    set({ rightPanelTab, showRightPanel: true }),

  toggleRightPanel: () => set({ showRightPanel: !get().showRightPanel }),

  setShowSettingsModal: (showSettingsModal) => set({ showSettingsModal }),

  updateAISettings: (partial) => {
    const next = { ...get().aiSettings, ...partial };
    saveToStorage("omnichart_ai_settings", next);
    set({ aiSettings: next });
  },

  setPaneCandles: (paneId, candles) =>
    set((state) => ({
      latestCandlesByPane: {
        ...state.latestCandlesByPane,
        [paneId]: candles,
      },
    })),

  setAIAnalysis: (aiAnalysis) => set({ aiAnalysis }),
}));
