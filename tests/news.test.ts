import { describe, expect, it } from 'vitest';
import { DEMO_NEWS, filterDemoNews } from '../server/news';

describe('demo news', () => {
  it('marks all demo items as fictional', () => {
    expect(DEMO_NEWS.length).toBeGreaterThan(0);
    expect(DEMO_NEWS.every((n) => n.fictional === true)).toBe(true);
  });

  it('filters by topic', () => {
    const crypto = filterDemoNews('crypto');
    expect(crypto.length).toBeGreaterThan(0);
    expect(crypto.every((n) => n.topic === 'crypto')).toBe(true);
  });

  it('returns all for all/undefined', () => {
    expect(filterDemoNews('all').length).toBe(DEMO_NEWS.length);
    expect(filterDemoNews(undefined).length).toBe(DEMO_NEWS.length);
  });
});
