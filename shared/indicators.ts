import type { Candle } from './types.js';

/** Simple moving average of closes. Returns nulls until window is filled. */
export function sma(closes: number[], period: number): (number | null)[] {
  const out: (number | null)[] = new Array(closes.length).fill(null);
  if (period <= 0) return out;
  let sum = 0;
  for (let i = 0; i < closes.length; i++) {
    sum += closes[i]!;
    if (i >= period) sum -= closes[i - period]!;
    if (i >= period - 1) out[i] = sum / period;
  }
  return out;
}

/** Exponential moving average of closes. */
export function ema(closes: number[], period: number): (number | null)[] {
  const out: (number | null)[] = new Array(closes.length).fill(null);
  if (period <= 0 || closes.length === 0) return out;
  const k = 2 / (period + 1);
  let prev: number | null = null;
  let seedSum = 0;
  for (let i = 0; i < closes.length; i++) {
    const c = closes[i]!;
    if (i < period - 1) {
      seedSum += c;
      continue;
    }
    if (i === period - 1) {
      seedSum += c;
      prev = seedSum / period;
      out[i] = prev;
      continue;
    }
    prev = c * k + (prev as number) * (1 - k);
    out[i] = prev;
  }
  return out;
}

/** Wilder RSI. */
export function rsi(closes: number[], period = 14): (number | null)[] {
  const out: (number | null)[] = new Array(closes.length).fill(null);
  if (closes.length < period + 1) return out;

  let avgGain = 0;
  let avgLoss = 0;
  for (let i = 1; i <= period; i++) {
    const diff = closes[i]! - closes[i - 1]!;
    if (diff >= 0) avgGain += diff;
    else avgLoss -= diff;
  }
  avgGain /= period;
  avgLoss /= period;
  out[period] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);

  for (let i = period + 1; i < closes.length; i++) {
    const diff = closes[i]! - closes[i - 1]!;
    const gain = diff > 0 ? diff : 0;
    const loss = diff < 0 ? -diff : 0;
    avgGain = (avgGain * (period - 1) + gain) / period;
    avgLoss = (avgLoss * (period - 1) + loss) / period;
    out[i] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);
  }
  return out;
}

export interface MacdPoint {
  macd: number | null;
  signal: number | null;
  hist: number | null;
}

/** MACD (12, 26, 9) on closes. */
export function macd(
  closes: number[],
  fast = 12,
  slow = 26,
  signalPeriod = 9,
): MacdPoint[] {
  const out: MacdPoint[] = closes.map(() => ({ macd: null, signal: null, hist: null }));
  if (closes.length < slow) return out;

  const emaFast = ema(closes, fast);
  const emaSlow = ema(closes, slow);
  const macdLine: (number | null)[] = closes.map((_, i) => {
    if (emaFast[i] == null || emaSlow[i] == null) return null;
    return emaFast[i]! - emaSlow[i]!;
  });

  const macdVals = macdLine.map((v) => (v == null ? 0 : v));
  // Signal EMA only meaningful once MACD exists; seed from first non-null stretch
  const firstMacdIdx = macdLine.findIndex((v) => v != null);
  if (firstMacdIdx < 0) return out;

  const signalLine: (number | null)[] = new Array(closes.length).fill(null);
  const k = 2 / (signalPeriod + 1);
  let prev: number | null = null;
  let seedSum = 0;
  let seeded = 0;
  for (let i = firstMacdIdx; i < closes.length; i++) {
    const m = macdLine[i];
    if (m == null) continue;
    if (seeded < signalPeriod) {
      seedSum += m;
      seeded += 1;
      if (seeded === signalPeriod) {
        prev = seedSum / signalPeriod;
        signalLine[i] = prev;
      }
      continue;
    }
    prev = m * k + (prev as number) * (1 - k);
    signalLine[i] = prev;
  }

  for (let i = 0; i < closes.length; i++) {
    const m = macdLine[i];
    const s = signalLine[i];
    out[i] = {
      macd: m,
      signal: s,
      hist: m != null && s != null ? m - s : null,
    };
  }
  return out;
}

/** Average true range-like mean of (high-low) over period. */
export function atrLike(candles: Candle[], period = 14): (number | null)[] {
  const out: (number | null)[] = new Array(candles.length).fill(null);
  if (candles.length === 0) return out;
  const tr: number[] = [];
  for (let i = 0; i < candles.length; i++) {
    const c = candles[i]!;
    if (i === 0) {
      tr.push(c.high - c.low);
    } else {
      const prev = candles[i - 1]!;
      tr.push(
        Math.max(c.high - c.low, Math.abs(c.high - prev.close), Math.abs(c.low - prev.close)),
      );
    }
  }
  let sum = 0;
  for (let i = 0; i < tr.length; i++) {
    sum += tr[i]!;
    if (i >= period) sum -= tr[i - period]!;
    if (i >= period - 1) out[i] = sum / period;
  }
  return out;
}

export function closesOf(candles: Candle[]): number[] {
  return candles.map((c) => c.close);
}

export function lastDefined<T>(arr: (T | null | undefined)[]): T | null {
  for (let i = arr.length - 1; i >= 0; i--) {
    const v = arr[i];
    if (v != null) return v as T;
  }
  return null;
}
