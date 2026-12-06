import { isSymbolId } from '../shared/symbols.js';
import type { Annotation, SymbolId, Timeframe } from '../shared/types.js';
import { TIMEFRAMES } from '../shared/types.js';

export function isTimeframe(v: unknown): v is Timeframe {
  return typeof v === 'string' && (TIMEFRAMES as string[]).includes(v);
}

export interface ValidationResult {
  ok: boolean;
  error?: string;
  value?: unknown;
}

export function validateAnnotationBody(body: unknown): ValidationResult {
  if (!body || typeof body !== 'object') {
    return { ok: false, error: 'Body must be a JSON object' };
  }
  const b = body as Record<string, unknown>;
  if (!b.symbol || typeof b.symbol !== 'string' || !isSymbolId(b.symbol)) {
    return { ok: false, error: 'symbol is required and must be a known SymbolId' };
  }
  const kind = b.kind;
  if (kind !== 'horizontal' && kind !== 'trendline' && kind !== 'marker' && kind !== 'text') {
    return { ok: false, error: 'kind must be horizontal|trendline|marker|text' };
  }
  if (b.timeframe != null && !isTimeframe(b.timeframe)) {
    return { ok: false, error: 'timeframe invalid' };
  }

  if (kind === 'horizontal') {
    if (typeof b.price !== 'number' || !Number.isFinite(b.price)) {
      return { ok: false, error: 'horizontal annotation requires numeric price' };
    }
  }
  if (kind === 'trendline') {
    if (!Array.isArray(b.points) || b.points.length !== 2) {
      return { ok: false, error: 'trendline requires points: [{time,price},{time,price}]' };
    }
    for (const p of b.points) {
      if (!p || typeof p !== 'object') return { ok: false, error: 'invalid trendline point' };
      const pt = p as Record<string, unknown>;
      if (typeof pt.time !== 'number' || typeof pt.price !== 'number') {
        return { ok: false, error: 'trendline points need numeric time and price' };
      }
    }
  }
  if (kind === 'marker') {
    if (typeof b.time !== 'number') {
      return { ok: false, error: 'marker requires numeric time' };
    }
  }
  if (kind === 'text') {
    if (typeof b.time !== 'number' || typeof b.price !== 'number' || typeof b.text !== 'string') {
      return { ok: false, error: 'text annotation requires time, price, and text' };
    }
  }

  return {
    ok: true,
    value: {
      symbol: b.symbol as SymbolId,
      timeframe: b.timeframe as Timeframe | undefined,
      kind,
      label: typeof b.label === 'string' ? b.label : undefined,
      color: typeof b.color === 'string' ? b.color : undefined,
      source: 'agent' as const,
      price: b.price,
      points: b.points,
      time: b.time,
      position: b.position,
      shape: b.shape,
      text: b.text,
    },
  };
}

export function validateAnalysisBody(body: unknown): ValidationResult {
  if (!body || typeof body !== 'object') {
    return { ok: false, error: 'Body must be a JSON object' };
  }
  const b = body as Record<string, unknown>;
  if (!b.symbol || typeof b.symbol !== 'string' || !isSymbolId(b.symbol)) {
    return { ok: false, error: 'symbol is required and must be a known SymbolId' };
  }
  if (typeof b.title !== 'string' || !b.title.trim()) {
    return { ok: false, error: 'title is required' };
  }
  if (typeof b.body !== 'string' || !b.body.trim()) {
    return { ok: false, error: 'body is required' };
  }
  if (b.timeframe != null && !isTimeframe(b.timeframe)) {
    return { ok: false, error: 'timeframe invalid' };
  }
  return {
    ok: true,
    value: {
      symbol: b.symbol as SymbolId,
      timeframe: b.timeframe as Timeframe | undefined,
      title: b.title.trim(),
      body: b.body.trim(),
      tags: Array.isArray(b.tags) ? b.tags.filter((t) => typeof t === 'string') : undefined,
      source: 'agent' as const,
    },
  };
}

export type { Annotation };
