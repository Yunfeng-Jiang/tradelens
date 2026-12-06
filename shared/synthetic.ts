import { SYNTHETIC_BASE } from './symbols.js';
import type { Candle, SymbolId, Timeframe } from './types.js';
import { TIMEFRAME_SECONDS } from './types.js';

/** Deterministic mulberry32 PRNG. */
export function mulberry32(seed: number): () => number {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

function hashSymbol(symbol: SymbolId): number {
  let h = 2166136261;
  for (let i = 0; i < symbol.length; i++) {
    h ^= symbol.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function roundPrice(symbol: SymbolId, price: number): number {
  const decimals =
    symbol === 'EURUSD' || symbol === 'GBPUSD'
      ? 5
      : symbol === 'USDJPY'
        ? 3
        : 2;
  const f = 10 ** decimals;
  return Math.round(price * f) / f;
}

function volFor(symbol: SymbolId): number {
  if (symbol === 'BTC' || symbol === 'ETH' || symbol === 'SOL') return 0.012;
  if (symbol === 'XAUUSD') return 0.004;
  if (symbol === 'EURUSD' || symbol === 'GBPUSD' || symbol === 'USDJPY') return 0.0015;
  return 0.006;
}

/**
 * Shared hourly path. Always walks from a fixed origin hour so the close at
 * any timestamp is identical regardless of how many bars a caller requests.
 * Origin is far enough in the past for typical barCounts.
 */
const ORIGIN_HOUR = 1_600_000_000; // fixed unix sec (aligned-ish); actual align below

type PathCache = { times: number[]; closes: number[] };
const pathCache = new Map<string, PathCache>();


export function generateHourlyPath(
  symbol: SymbolId,
  hoursNeeded = 400,
  endTimeSec?: number,
): { times: number[]; closes: number[] } {
  const end = endTimeSec ?? Math.floor(Date.now() / 1000);
  const endHour = Math.floor(end / 3600) * 3600;
  const origin = Math.floor(ORIGIN_HOUR / 3600) * 3600;
  const cacheKey = `${symbol}:${endHour}`;

  let full = pathCache.get(cacheKey);
  if (!full) {
    const rng = mulberry32((hashSymbol(symbol) ^ 0x7ead51e) >>> 0);
    const base = SYNTHETIC_BASE[symbol];
    const vol = volFor(symbol);
    let price = base * (0.92 + rng() * 0.16);
    const times: number[] = [];
    const closes: number[] = [];
    for (let t = origin; t <= endHour; t += 3600) {
      const shock = (rng() - 0.5) * 2 * vol;
      const revert = ((base - price) / base) * 0.02;
      price = Math.max(price * (1 + shock + revert), base * 0.05);
      times.push(t);
      closes.push(roundPrice(symbol, price));
    }
    full = { times, closes };
    pathCache.set(cacheKey, full);
  }

  const keepFrom = endHour - (hoursNeeded - 1) * 3600;
  const start = full.times.findIndex((t) => t >= keepFrom);
  const idx = start < 0 ? 0 : start;
  return { times: full.times.slice(idx), closes: full.closes.slice(idx) };
}

function candleFromPath(
  symbol: SymbolId,
  time: number,
  open: number,
  close: number,
  rng: () => number,
): Candle {
  const mid = (open + close) / 2;
  const range = Math.max(Math.abs(close - open), mid * 0.001 * (0.3 + rng()));
  const high = roundPrice(symbol, Math.max(open, close) + range * (0.2 + rng() * 0.8));
  const low = roundPrice(symbol, Math.min(open, close) - range * (0.2 + rng() * 0.8));
  const volume = Math.round(100 + rng() * 9000);
  return {
    time,
    open: roundPrice(symbol, open),
    high: Math.max(high, open, close),
    low: Math.min(low, open, close),
    close: roundPrice(symbol, close),
    volume,
  };
}

/**
 * Build OHLC for any timeframe from the shared hourly path.
 * Last daily close == last hourly close for the same endTimeSec.
 */
export function synthesizeSeries(
  symbol: SymbolId,
  timeframe: Timeframe,
  barCount = 300,
  endTimeSec?: number,
): Candle[] {
  const tfSec = TIMEFRAME_SECONDS[timeframe];
  const hoursNeeded =
    timeframe === '1D'
      ? barCount * 24 + 48
      : timeframe === '4h'
        ? barCount * 4 + 24
        : timeframe === '1h'
          ? barCount + 24
          : Math.ceil((barCount * tfSec) / 3600) + 48;

  const { times, closes } = generateHourlyPath(symbol, hoursNeeded, endTimeSec);
  const rng = mulberry32((hashSymbol(symbol) ^ tfSec ^ 0xabc123) >>> 0);

  if (tfSec >= 3600) {
    const step = Math.round(tfSec / 3600);
    const candles: Candle[] = [];
    // Align so final bucket includes the last hour
    const rem = times.length % step;
    const startIdx = rem === 0 ? 0 : rem;
    for (let i = startIdx; i + step - 1 < times.length; i += step) {
      const sliceTimes = times.slice(i, i + step);
      const sliceCloses = closes.slice(i, i + step);
      const o = i === 0 ? sliceCloses[0]! : (closes[i - 1] ?? sliceCloses[0]!);
      const c = sliceCloses[sliceCloses.length - 1]!;
      const highRaw = Math.max(o, c, ...sliceCloses);
      const lowRaw = Math.min(o, c, ...sliceCloses);
      const high = roundPrice(symbol, highRaw * (1 + rng() * 0.0003));
      const low = roundPrice(symbol, lowRaw * (1 - rng() * 0.0003));
      const volume = Math.round(sliceCloses.reduce((a) => a + 100 + rng() * 9000, 0));
      candles.push({
        time: sliceTimes[0]!,
        open: roundPrice(symbol, o),
        high: Math.max(high, o, c),
        low: Math.min(low, o, c),
        close: roundPrice(symbol, c),
        volume,
      });
    }
    return candles.slice(-barCount);
  }

  const barsPerHour = Math.round(3600 / tfSec);
  const candles: Candle[] = [];
  for (let h = 1; h < times.length; h++) {
    const hourEnd = times[h]!;
    const hourClose = closes[h]!;
    const hourOpen = closes[h - 1]!;
    let px = hourOpen;
    for (let b = 0; b < barsPerHour; b++) {
      const t = hourEnd - (barsPerHour - 1 - b) * tfSec;
      const progress = (b + 1) / barsPerHour;
      const target = hourOpen + (hourClose - hourOpen) * progress;
      const noise = (rng() - 0.5) * Math.abs(hourClose - hourOpen) * 0.15;
      const next = b === barsPerHour - 1 ? hourClose : target + noise;
      candles.push(candleFromPath(symbol, t, px, next, rng));
      px = next;
    }
  }
  return candles.slice(-barCount);
}

export function assertDailyMatchesHourly(
  symbol: SymbolId,
  endTimeSec?: number,
): { dailyClose: number; hourlyClose: number } {
  const daily = synthesizeSeries(symbol, '1D', 60, endTimeSec);
  const hourly = synthesizeSeries(symbol, '1h', 48, endTimeSec);
  return {
    dailyClose: daily[daily.length - 1]!.close,
    hourlyClose: hourly[hourly.length - 1]!.close,
  };
}
