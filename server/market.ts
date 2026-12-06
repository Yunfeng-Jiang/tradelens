import { BINANCE_SYMBOL, COINBASE_PRODUCT, SYMBOL_MAP } from '../shared/symbols.js';
import { synthesizeSeries } from '../shared/synthetic.js';
import type {
  Candle,
  MarketSeries,
  SymbolId,
  Timeframe,
  WatchlistQuote,
} from '../shared/types.js';
import { TIMEFRAME_SECONDS } from '../shared/types.js';

const BINANCE_TF: Record<Timeframe, string> = {
  '1m': '1m',
  '5m': '5m',
  '15m': '15m',
  '1h': '1h',
  '4h': '4h',
  '1D': '1d',
};

async function fetchBinance(
  symbol: SymbolId,
  timeframe: Timeframe,
  limit = 300,
): Promise<Candle[] | null> {
  const pair = BINANCE_SYMBOL[symbol];
  if (!pair) return null;
  const interval = BINANCE_TF[timeframe];
  const url = `https://api.binance.com/api/v3/klines?symbol=${pair}&interval=${interval}&limit=${limit}`;
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 4000);
    const res = await fetch(url, { signal: ctrl.signal });
    clearTimeout(timer);
    if (!res.ok) return null;
    const raw = (await res.json()) as unknown;
    if (!Array.isArray(raw)) return null;
    return raw.map((row) => {
      const r = row as (string | number)[];
      return {
        time: Math.floor(Number(r[0]) / 1000),
        open: Number(r[1]),
        high: Number(r[2]),
        low: Number(r[3]),
        close: Number(r[4]),
        volume: Number(r[5]),
      };
    });
  } catch {
    return null;
  }
}

async function fetchCoinbase(
  symbol: SymbolId,
  timeframe: Timeframe,
  limit = 300,
): Promise<Candle[] | null> {
  const product = COINBASE_PRODUCT[symbol];
  if (!product) return null;
  const granularity = TIMEFRAME_SECONDS[timeframe];
  // Coinbase max 300 candles per request
  const end = Math.floor(Date.now() / 1000);
  const start = end - granularity * limit;
  const url = `https://api.exchange.coinbase.com/products/${product}/candles?granularity=${granularity}&start=${new Date(start * 1000).toISOString()}&end=${new Date(end * 1000).toISOString()}`;
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 4000);
    const res = await fetch(url, {
      signal: ctrl.signal,
      headers: { 'User-Agent': 'TradeLens/1.0' },
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    const raw = (await res.json()) as unknown;
    if (!Array.isArray(raw)) return null;
    // Coinbase returns [time, low, high, open, close, volume] newest first
    const candles: Candle[] = raw
      .map((row) => {
        const r = row as number[];
        return {
          time: Number(r[0]),
          low: Number(r[1]),
          high: Number(r[2]),
          open: Number(r[3]),
          close: Number(r[4]),
          volume: Number(r[5]),
        };
      })
      .sort((a, b) => a.time - b.time);
    return candles.slice(-limit);
  } catch {
    return null;
  }
}

export async function getMarketSeries(
  symbol: SymbolId,
  timeframe: Timeframe,
  limit = 300,
): Promise<MarketSeries> {
  const meta = SYMBOL_MAP[symbol];
  if (meta.liveCapable) {
    const binance = await fetchBinance(symbol, timeframe, limit);
    if (binance && binance.length > 10) {
      return { symbol, timeframe, candles: binance, source: 'binance' };
    }
    const coinbase = await fetchCoinbase(symbol, timeframe, limit);
    if (coinbase && coinbase.length > 10) {
      return { symbol, timeframe, candles: coinbase, source: 'coinbase' };
    }
  }
  return {
    symbol,
    timeframe,
    candles: synthesizeSeries(symbol, timeframe, limit),
    source: 'synthetic',
  };
}

/** Watchlist quotes aligned to last hourly close of each symbol. */
export async function getWatchlist(): Promise<WatchlistQuote[]> {
  const out: WatchlistQuote[] = [];
  for (const meta of Object.values(SYMBOL_MAP)) {
    const series = await getMarketSeries(meta.id, '1h', 48);
    const candles = series.candles;
    if (candles.length === 0) continue;
    const last = candles[candles.length - 1]!;
    const prev = candles[Math.max(0, candles.length - 25)]!; // ~24h ago
    const changePct = prev.close ? ((last.close - prev.close) / prev.close) * 100 : 0;
    out.push({
      symbol: meta.id,
      price: last.close,
      changePct,
      source: series.source,
    });
  }
  return out;
}
