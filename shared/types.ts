/** Shared types for TradeLens client and server. */

export type Timeframe = '1m' | '5m' | '15m' | '1h' | '4h' | '1D';

export type ChartType = 'candle' | 'line';

export type SymbolId =
  | 'BTC'
  | 'ETH'
  | 'SOL'
  | 'EURUSD'
  | 'GBPUSD'
  | 'USDJPY'
  | 'XAUUSD'
  | 'SPX'
  | 'NDX';

export interface SymbolMeta {
  id: SymbolId;
  displayName: string;
  category: 'crypto' | 'fx' | 'commodity' | 'index';
  decimals: number;
  /** Prefer public exchange feed when available */
  liveCapable: boolean;
}

export interface Candle {
  time: number; // unix seconds
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface MarketSeries {
  symbol: SymbolId;
  timeframe: Timeframe;
  candles: Candle[];
  source: 'binance' | 'coinbase' | 'synthetic';
}

export interface WatchlistQuote {
  symbol: SymbolId;
  price: number;
  changePct: number;
  source: MarketSeries['source'];
}

export type AnnotationKind = 'horizontal' | 'trendline' | 'marker' | 'text';

export interface AnnotationBase {
  id: string;
  symbol: SymbolId;
  timeframe?: Timeframe;
  kind: AnnotationKind;
  label?: string;
  color?: string;
  createdAt: number;
  source: 'user' | 'agent';
}

export interface HorizontalAnnotation extends AnnotationBase {
  kind: 'horizontal';
  price: number;
}

export interface TrendlineAnnotation extends AnnotationBase {
  kind: 'trendline';
  points: [{ time: number; price: number }, { time: number; price: number }];
}

export interface MarkerAnnotation extends AnnotationBase {
  kind: 'marker';
  time: number;
  price?: number;
  position?: 'aboveBar' | 'belowBar' | 'inBar';
  shape?: 'circle' | 'square' | 'arrowUp' | 'arrowDown';
  text?: string;
}

export interface TextAnnotation extends AnnotationBase {
  kind: 'text';
  time: number;
  price: number;
  text: string;
}

export type Annotation =
  | HorizontalAnnotation
  | TrendlineAnnotation
  | MarkerAnnotation
  | TextAnnotation;

export interface AnalysisNote {
  id: string;
  symbol: SymbolId;
  timeframe?: Timeframe;
  title: string;
  body: string;
  tags?: string[];
  createdAt: number;
  source: 'user' | 'agent' | 'desk';
}

export interface DeskMemo {
  symbol: SymbolId;
  timeframe: Timeframe;
  generatedAt: number;
  mode: 'local' | 'openai-prose';
  disclaimer: string;
  trend: string;
  keyLevels: { support: number[]; resistance: number[] };
  momentum: string;
  volatility: string;
  invalidation: string;
  metrics: {
    lastClose: number;
    sma20: number | null;
    sma50: number | null;
    ema21: number | null;
    rsi14: number | null;
    macd: { macd: number; signal: number; hist: number } | null;
    atrLike: number | null;
    swingHigh: number | null;
    swingLow: number | null;
  };
  prose: string;
}

export interface NewsItem {
  id: string;
  title: string;
  summary: string;
  source: string;
  topic: 'crypto' | 'macro' | 'markets' | 'general';
  publishedAt: string;
  url?: string;
  fictional: boolean;
}

export interface ChartContext {
  symbol: SymbolId;
  timeframe: Timeframe;
  visibleRange: { from: number; to: number } | null;
  candles: Candle[];
  source: MarketSeries['source'];
  lastClose: number | null;
}

export interface AgentContextResponse {
  ok: true;
  context: ChartContext;
  annotations: Annotation[];
  notes: AnalysisNote[];
}

export type IndicatorId = 'volume' | 'sma20' | 'sma50' | 'ema21' | 'rsi' | 'macd';

export const TIMEFRAMES: Timeframe[] = ['1m', '5m', '15m', '1h', '4h', '1D'];

export const TIMEFRAME_SECONDS: Record<Timeframe, number> = {
  '1m': 60,
  '5m': 300,
  '15m': 900,
  '1h': 3600,
  '4h': 14400,
  '1D': 86400,
};
