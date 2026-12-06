import type {
  AnalysisNote,
  Annotation,
  Candle,
  DeskMemo,
  MarketSeries,
  NewsItem,
  SymbolId,
  Timeframe,
  WatchlistQuote,
} from '../shared/types';

async function json<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  const data = (await res.json()) as T & { ok?: boolean; error?: string };
  if (!res.ok) {
    throw new Error((data as { error?: string }).error ?? res.statusText);
  }
  return data;
}

export async function fetchWatchlist(): Promise<WatchlistQuote[]> {
  const data = await json<{ quotes: WatchlistQuote[] }>('/api/ui/watchlist');
  return data.quotes;
}

export async function fetchCandles(
  symbol: SymbolId,
  timeframe: Timeframe,
): Promise<MarketSeries> {
  return json<MarketSeries & { ok: boolean }>(
    `/api/ui/candles?symbol=${symbol}&timeframe=${timeframe}`,
  );
}

export async function fetchDesk(
  symbol: SymbolId,
  timeframe: Timeframe,
): Promise<{ memo: DeskMemo; source: string }> {
  return json(`/api/ui/desk?symbol=${symbol}&timeframe=${timeframe}`);
}

export async function fetchNews(
  topic: string,
): Promise<{ items: NewsItem[]; mode: 'demo' | 'newsapi' }> {
  return json(`/api/ui/news?topic=${encodeURIComponent(topic)}`);
}

export async function fetchAnnotations(symbol?: SymbolId): Promise<Annotation[]> {
  const q = symbol ? `?symbol=${symbol}` : '';
  const data = await json<{ annotations: Annotation[] }>(`/api/ui/annotations${q}`);
  return data.annotations;
}

export async function postUiAnnotation(
  body: Record<string, unknown>,
): Promise<Annotation> {
  const data = await json<{ annotation: Annotation }>('/api/ui/annotations', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return data.annotation;
}

export async function fetchNotes(symbol?: SymbolId): Promise<AnalysisNote[]> {
  const q = symbol ? `?symbol=${symbol}` : '';
  const data = await json<{ notes: AnalysisNote[] }>(`/api/ui/notes${q}`);
  return data.notes;
}

export async function pushContext(payload: {
  symbol: SymbolId;
  timeframe: Timeframe;
  visibleRange: { from: number; to: number } | null;
  candles: Candle[];
  source: string;
  lastClose: number | null;
}): Promise<void> {
  await json('/api/ui/context', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}
