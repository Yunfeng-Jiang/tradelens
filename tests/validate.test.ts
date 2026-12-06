import { describe, expect, it } from 'vitest';
import { validateAnalysisBody, validateAnnotationBody } from '../server/validate';

describe('annotation validation', () => {
  it('accepts a horizontal level', () => {
    const v = validateAnnotationBody({
      symbol: 'BTC',
      kind: 'horizontal',
      price: 65000,
    });
    expect(v.ok).toBe(true);
  });

  it('rejects malformed bodies', () => {
    expect(validateAnnotationBody(null).ok).toBe(false);
    expect(validateAnnotationBody({}).ok).toBe(false);
    expect(validateAnnotationBody({ symbol: 'BTC', kind: 'horizontal' }).ok).toBe(false);
    expect(
      validateAnnotationBody({ symbol: 'NOPE', kind: 'horizontal', price: 1 }).ok,
    ).toBe(false);
    expect(
      validateAnnotationBody({ symbol: 'BTC', kind: 'trendline', points: [{ time: 1 }] }).ok,
    ).toBe(false);
  });

  it('accepts trendline with two points', () => {
    const v = validateAnnotationBody({
      symbol: 'ETH',
      kind: 'trendline',
      points: [
        { time: 1, price: 10 },
        { time: 2, price: 12 },
      ],
    });
    expect(v.ok).toBe(true);
  });
});

describe('analysis validation', () => {
  it('requires title and body', () => {
    expect(validateAnalysisBody({ symbol: 'BTC' }).ok).toBe(false);
    expect(
      validateAnalysisBody({ symbol: 'BTC', title: 'Hi', body: 'There' }).ok,
    ).toBe(true);
  });
});
