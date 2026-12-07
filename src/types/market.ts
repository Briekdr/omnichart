export type AssetClass = "crypto" | "stocks" | "forex" | "commodities";

export type Timeframe = "1m" | "5m" | "15m" | "1h" | "4h" | "1d" | "1w";

export type ChartType = "candlestick" | "line" | "area" | "hollow";

export type LayoutMode = "1" | "2h" | "2v" | "4";

export type DrawingTool =
  | "cursor"
  | "trendline"
  | "hline"
  | "fib"
  | "measure";

export type IndicatorType =
  | "SMA"
  | "EMA"
  | "BB"
  | "VWAP"
  | "RSI"
  | "MACD";

export interface Candle {
  time: number; // unix seconds
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface WatchlistItem {
  symbol: string;
  name: string;
  assetClass: AssetClass;
  price?: number;
  changePercent?: number;
  addedPrice?: number;
  addedAt?: number;
}

export interface WatchlistFolder {
  id: string;
  name: string;
  items: WatchlistItem[];
  createdAt: number;
}

export interface IndicatorConfig {
  id: string;
  type: IndicatorType;
  period: number;
  color: string;
  visible: boolean;
}

export interface DrawingPoint {
  time: number;
  price: number;
}

export interface DrawingItem {
  id: string;
  tool: Exclude<DrawingTool, "cursor">;
  points: DrawingPoint[];
  color: string;
  label?: string;
}

export interface ChartPaneConfig {
  id: string;
  symbol: string;
  name: string;
  assetClass: AssetClass;
  timeframe: Timeframe;
  chartType: ChartType;
  indicators: IndicatorConfig[];
  drawings: DrawingItem[];
}

export interface PriceAlert {
  id: string;
  symbol: string;
  condition: "above" | "below";
  targetPrice: number;
  active: boolean;
  triggered: boolean;
  createdAt: number;
  note?: string;
}

export interface NewsItem {
  title: string;
  link: string;
  pub_date: string;
  source: string;
}

export interface SentimentData {
  value: number;
  classification: string;
  timestamp: string;
}

export interface PatternDetection {
  name: string;
  signal: "bullish" | "bearish" | "neutral";
  description: string;
}

export interface AIAnalysisResult {
  symbol: string;
  timeframe: Timeframe;
  score: number; // -100 to +100
  bias: "Bullish" | "Bearish" | "Neutral";
  summary: string;
  patterns: PatternDetection[];
  supportLevels: number[];
  resistanceLevels: number[];
  metrics: {
    rsi14: number | null;
    ema20: number | null;
    ema50: number | null;
    macdHist: number | null;
    bbPosition: string;
  };
  generatedAt: number;
}

export interface AISettings {
  provider: "local" | "openai-compatible";
  apiUrl: string;
  apiKey: string;
  model: string;
}

export interface PortfolioHolding {
  id: string;
  symbol: string;
  name: string;
  quantity: number;
  avgPrice: number;
  createdAt: number;
}
