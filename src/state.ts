import type {
  AnalysisNote,
  Annotation,
  ChartType,
  IndicatorId,
  SymbolId,
  Timeframe,
} from '../shared/types';

export interface AppState {
  symbol: SymbolId;
  timeframe: Timeframe;
  chartType: ChartType;
  indicators: Set<IndicatorId>;
  drawMode: 'none' | 'horizontal' | 'trendline' | 'text';
  trendDraft: { time: number; price: number } | null;
  feedSource: string;
}

export function createInitialState(): AppState {
  return {
    symbol: 'BTC',
    timeframe: '1h',
    chartType: 'candle',
    indicators: new Set<IndicatorId>(['volume', 'sma20']),
    drawMode: 'none',
    trendDraft: null,
    feedSource: '…',
  };
}

export type NoteListener = (notes: AnalysisNote[]) => void;
export type AnnotationListener = (annotations: Annotation[]) => void;
