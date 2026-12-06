import { describe, expect, it } from 'vitest';
import { assertDailyMatchesHourly, synthesizeSeries } from '../shared/synthetic';

describe('synthetic path consistency', () => {
  it('daily close matches last hourly close for BTC', () => {
    const end = 1_700_000_000; // fixed
    const { dailyClose, hourlyClose } = assertDailyMatchesHourly('BTC', end);
    expect(dailyClose).toBe(hourlyClose);
  });

  it('daily close matches last hourly close for EURUSD', () => {
    const end = 1_700_000_000;
    const { dailyClose, hourlyClose } = assertDailyMatchesHourly('EURUSD', end);
    expect(dailyClose).toBe(hourlyClose);
  });

  it('is deterministic across reloads', () => {
    const end = 1_735_000_000;
    const a = synthesizeSeries('ETH', '1h', 100, end);
    const b = synthesizeSeries('ETH', '1h', 100, end);
    expect(a).toEqual(b);
  });

  it('sub-hour last bar close equals hourly close', () => {
    const end = 1_735_000_000;
    const hourly = synthesizeSeries('SOL', '1h', 10, end);
    const m15 = synthesizeSeries('SOL', '15m', 40, end);
    expect(m15[m15.length - 1]!.close).toBe(hourly[hourly.length - 1]!.close);
  });
});
