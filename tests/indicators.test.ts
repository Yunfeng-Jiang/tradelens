import { describe, expect, it } from 'vitest';
import { ema, macd, rsi, sma } from '../shared/indicators';

describe('sma', () => {
  it('computes known SMA(3)', () => {
    const closes = [1, 2, 3, 4, 5];
    const out = sma(closes, 3);
    expect(out[0]).toBeNull();
    expect(out[1]).toBeNull();
    expect(out[2]).toBeCloseTo(2, 10);
    expect(out[3]).toBeCloseTo(3, 10);
    expect(out[4]).toBeCloseTo(4, 10);
  });

  it('returns all nulls for empty input', () => {
    expect(sma([], 5)).toEqual([]);
  });
});

describe('ema', () => {
  it('seeds with SMA then smooths', () => {
    const closes = [10, 11, 12, 13, 14, 15];
    const out = ema(closes, 3);
    expect(out[0]).toBeNull();
    expect(out[1]).toBeNull();
    expect(out[2]).toBeCloseTo(11, 10); // (10+11+12)/3
    // next = 13 * k + 11 * (1-k), k=0.5
    expect(out[3]).toBeCloseTo(13 * 0.5 + 11 * 0.5, 10);
  });
});

describe('rsi', () => {
  it('matches a hand-worked short series length gate', () => {
    const closes = Array.from({ length: 20 }, (_, i) => 100 + i);
    const out = rsi(closes, 14);
    expect(out[13]).toBeNull();
    expect(out[14]).not.toBeNull();
    // steadily rising prices => RSI near 100
    expect(out[out.length - 1]!).toBeGreaterThan(90);
  });

  it('handles flat prices without NaN', () => {
    const closes = Array.from({ length: 30 }, () => 50);
    const out = rsi(closes, 14);
    const last = out[out.length - 1];
    expect(last).not.toBeNull();
    expect(Number.isFinite(last!)).toBe(true);
  });
});

describe('macd', () => {
  it('produces macd/signal/hist after warm-up', () => {
    const closes = Array.from({ length: 80 }, (_, i) => 100 + Math.sin(i / 5) * 5 + i * 0.1);
    const out = macd(closes);
    const last = out[out.length - 1]!;
    expect(last.macd).not.toBeNull();
    expect(last.signal).not.toBeNull();
    expect(last.hist).not.toBeNull();
    expect(last.hist!).toBeCloseTo(last.macd! - last.signal!, 8);
  });
});
