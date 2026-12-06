import type { IncomingMessage, ServerResponse } from 'node:http';
import { isSymbolId } from '../shared/symbols.js';
import type {
  AnalysisNote,
  Annotation,
  SymbolId,
  Timeframe,
} from '../shared/types.js';
import { TIMEFRAMES } from '../shared/types.js';
import { requireAgentAuth } from './auth.js';
import { buildDeskMemo, maybeRewriteProse } from './desk.js';
import { getMarketSeries, getWatchlist } from './market.js';
import { getNews } from './news.js';
import { store } from './store.js';
import { isTimeframe, validateAnalysisBody, validateAnnotationBody } from './validate.js';

export type BroadcastFn = (event: string, payload: unknown) => void;

async function readJson(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  const raw = Buffer.concat(chunks).toString('utf8');
  if (!raw) return {};
  return JSON.parse(raw) as unknown;
}

function send(res: ServerResponse, status: number, data: unknown) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function parseSymbol(v: string | null): SymbolId | null {
  if (!v || !isSymbolId(v)) return null;
  return v;
}

function parseTf(v: string | null): Timeframe | null {
  if (!v || !isTimeframe(v)) return null;
  return v;
}

export async function handleApi(
  req: IncomingMessage,
  res: ServerResponse,
  url: URL,
  broadcast: BroadcastFn,
): Promise<boolean> {
  const path = url.pathname;
  const method = req.method ?? 'GET';

  // Health
  if (path === '/api/health' && method === 'GET') {
    send(res, 200, { ok: true, service: 'tradelens' });
    return true;
  }

  // ---- UI routes (no AGENT_TOKEN) ----
  if (path === '/api/ui/watchlist' && method === 'GET') {
    const quotes = await getWatchlist();
    send(res, 200, { ok: true, quotes });
    return true;
  }

  if (path === '/api/ui/candles' && method === 'GET') {
    const symbol = parseSymbol(url.searchParams.get('symbol'));
    const timeframe = parseTf(url.searchParams.get('timeframe')) ?? '1h';
    if (!symbol) {
      send(res, 400, { ok: false, error: 'symbol required' });
      return true;
    }
    const series = await getMarketSeries(symbol, timeframe);
    store.setContext({
      symbol,
      timeframe,
      candles: series.candles.slice(-120),
      source: series.source,
      lastClose: series.candles[series.candles.length - 1]?.close ?? null,
      visibleRange:
        series.candles.length > 0
          ? {
              from: series.candles[0]!.time,
              to: series.candles[series.candles.length - 1]!.time,
            }
          : null,
    });
    send(res, 200, { ok: true, ...series });
    return true;
  }

  if (path === '/api/ui/desk' && method === 'GET') {
    const symbol = parseSymbol(url.searchParams.get('symbol')) ?? store.context.symbol;
    const timeframe = parseTf(url.searchParams.get('timeframe')) ?? store.context.timeframe;
    const series = await getMarketSeries(symbol, timeframe);
    let memo = buildDeskMemo(symbol, timeframe, series.candles);
    memo = await maybeRewriteProse(memo);
    send(res, 200, { ok: true, memo, source: series.source });
    return true;
  }

  if (path === '/api/ui/news' && method === 'GET') {
    const topic = url.searchParams.get('topic') ?? undefined;
    const result = await getNews(topic === 'all' ? undefined : topic ?? undefined);
    send(res, 200, { ok: true, ...result });
    return true;
  }

  if (path === '/api/ui/annotations' && method === 'GET') {
    const symbol = parseSymbol(url.searchParams.get('symbol')) ?? undefined;
    send(res, 200, { ok: true, annotations: store.listAnnotations(symbol) });
    return true;
  }

  if (path === '/api/ui/annotations' && method === 'POST') {
    let body: unknown;
    try {
      body = await readJson(req);
    } catch {
      send(res, 400, { ok: false, error: 'Invalid JSON' });
      return true;
    }
    const v = validateAnnotationBody(body);
    if (!v.ok) {
      send(res, 400, { ok: false, error: v.error });
      return true;
    }
    const raw = v.value as Omit<Annotation, 'id' | 'createdAt'> & { source?: 'user' | 'agent' };
    // UI posts as user
    const annotation = store.addAnnotation({ ...raw, source: 'user' });
    broadcast('annotation', annotation);
    send(res, 201, { ok: true, annotation });
    return true;
  }

  if (path === '/api/ui/notes' && method === 'GET') {
    const symbol = parseSymbol(url.searchParams.get('symbol')) ?? undefined;
    send(res, 200, { ok: true, notes: store.listNotes(symbol) });
    return true;
  }

  if (path === '/api/ui/context' && method === 'POST') {
    let body: unknown;
    try {
      body = await readJson(req);
    } catch {
      send(res, 400, { ok: false, error: 'Invalid JSON' });
      return true;
    }
    const b = body as Record<string, unknown>;
    if (typeof b.symbol === 'string' && isSymbolId(b.symbol) && isTimeframe(b.timeframe)) {
      store.setContext({
        symbol: b.symbol,
        timeframe: b.timeframe as Timeframe,
        visibleRange: (b.visibleRange as { from: number; to: number } | null) ?? null,
        candles: Array.isArray(b.candles) ? (b.candles as typeof store.context.candles) : store.context.candles,
        source: (b.source as typeof store.context.source) ?? store.context.source,
        lastClose: typeof b.lastClose === 'number' ? b.lastClose : store.context.lastClose,
      });
      broadcast('context', store.context);
      send(res, 200, { ok: true });
      return true;
    }
    send(res, 400, { ok: false, error: 'symbol and timeframe required' });
    return true;
  }

  if (path === '/api/ui/meta' && method === 'GET') {
    send(res, 200, {
      ok: true,
      timeframes: TIMEFRAMES,
      agentAuthRequired: Boolean(process.env.AGENT_TOKEN?.trim()),
    });
    return true;
  }

  // ---- Agent protocol ----
  if (path === '/api/v1/context' && method === 'GET') {
    const auth = requireAgentAuth(req);
    if (!auth.ok) {
      send(res, auth.status, { ok: false, error: auth.error });
      return true;
    }
    send(res, 200, {
      ok: true,
      context: store.context,
      annotations: store.listAnnotations(store.context.symbol),
      notes: store.listNotes(store.context.symbol),
    });
    return true;
  }

  if (path === '/api/v1/annotations' && method === 'POST') {
    const auth = requireAgentAuth(req);
    if (!auth.ok) {
      send(res, auth.status, { ok: false, error: auth.error });
      return true;
    }
    let body: unknown;
    try {
      body = await readJson(req);
    } catch {
      send(res, 400, { ok: false, error: 'Invalid JSON' });
      return true;
    }
    const v = validateAnnotationBody(body);
    if (!v.ok) {
      send(res, 400, { ok: false, error: v.error });
      return true;
    }
    const annotation = store.addAnnotation(
      v.value as Omit<Annotation, 'id' | 'createdAt'>,
    );
    broadcast('annotation', annotation);
    send(res, 201, { ok: true, annotation });
    return true;
  }

  if (path === '/api/v1/analysis' && method === 'POST') {
    const auth = requireAgentAuth(req);
    if (!auth.ok) {
      send(res, auth.status, { ok: false, error: auth.error });
      return true;
    }
    let body: unknown;
    try {
      body = await readJson(req);
    } catch {
      send(res, 400, { ok: false, error: 'Invalid JSON' });
      return true;
    }
    const v = validateAnalysisBody(body);
    if (!v.ok) {
      send(res, 400, { ok: false, error: v.error });
      return true;
    }
    const note = store.addNote(v.value as Omit<AnalysisNote, 'id' | 'createdAt'>);
    broadcast('analysis', note);
    send(res, 201, { ok: true, note });
    return true;
  }

  if (path.startsWith('/api/')) {
    send(res, 404, { ok: false, error: `No route ${method} ${path}` });
    return true;
  }

  return false;
}
