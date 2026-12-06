import { randomUUID } from 'node:crypto';
import type {
  AnalysisNote,
  Annotation,
  ChartContext,
  SymbolId,
  Timeframe,
} from '../shared/types.js';

/** In-memory agent/user annotations and notes. Cleared on process restart. */
class MemoryStore {
  annotations: Annotation[] = [];
  notes: AnalysisNote[] = [];
  /** Latest UI chart context, updated by the browser. */
  context: ChartContext = {
    symbol: 'BTC',
    timeframe: '1h',
    visibleRange: null,
    candles: [],
    source: 'synthetic',
    lastClose: null,
  };

  setContext(partial: Partial<ChartContext> & { symbol: SymbolId; timeframe: Timeframe }) {
    this.context = {
      ...this.context,
      ...partial,
      candles: partial.candles ?? this.context.candles,
    };
  }

  addAnnotation(input: Omit<Annotation, 'id' | 'createdAt'> & { id?: string }): Annotation {
    const annotation = {
      ...input,
      id: input.id ?? randomUUID(),
      createdAt: Date.now(),
    } as Annotation;
    this.annotations.push(annotation);
    return annotation;
  }

  addNote(input: Omit<AnalysisNote, 'id' | 'createdAt'> & { id?: string }): AnalysisNote {
    const note: AnalysisNote = {
      ...input,
      id: input.id ?? randomUUID(),
      createdAt: Date.now(),
    };
    this.notes.push(note);
    return note;
  }

  listAnnotations(symbol?: SymbolId): Annotation[] {
    return symbol
      ? this.annotations.filter((a) => a.symbol === symbol)
      : [...this.annotations];
  }

  listNotes(symbol?: SymbolId): AnalysisNote[] {
    return symbol ? this.notes.filter((n) => n.symbol === symbol) : [...this.notes];
  }

  clear() {
    this.annotations = [];
    this.notes = [];
  }
}

export const store = new MemoryStore();
