import { describe, expect, it } from 'vitest';
import { buildDeskMemo } from '../server/desk';
import { synthesizeSeries } from '../shared/synthetic';
import type { Candle } from '../shared/types';

describe('desk heuristics', () => {
  it('returns expected fields on a normal series', () => {
    const candles = synthesizeSeries('BTC', '1h', 120, 1_735_000_000);
    const memo = buildDeskMemo('BTC', '1h', candles);
    expect(memo.symbol).toBe('BTC');
    expect(memo.timeframe).toBe('1h');
    expect(memo.trend).toBeTruthy();
    expect(memo.momentum).toBeTruthy();
    expect(memo.volatility).toBeTruthy();
    expect(memo.invalidation).toBeTruthy();
    expect(memo.prose).toBeTruthy();
    expect(memo.metrics.lastClose).toBe(candles[candles.length - 1]!.close);
    expect(memo.disclaimer.toLowerCase()).toContain('not trading advice');
    expect(memo.mode).toBe('local');
  });

  it('does not throw on short series', () => {
    const short: Candle[] = [
      { time: 1, open: 1, high: 2, low: 0.5, close: 1.2, volume: 10 },
      { time: 2, open: 1.2, high: 1.3, low: 1.0, close: 1.1, volume: 11 },
    ];
    const memo = buildDeskMemo('ETH', '15m', short);
    expect(memo.keyLevels.support).toEqual([]);
    expect(memo.prose.toLowerCase()).toContain('short');
  });

  it('handles empty series', () => {
    const memo = buildDeskMemo('SPX', '1D', []);
    expect(memo.metrics.lastClose).toBe(0);
    expect(memo.metrics.rsi14).toBeNull();
  });
});
