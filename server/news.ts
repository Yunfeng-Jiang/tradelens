import type { NewsItem } from '../shared/types.js';

export const DEMO_NEWS: NewsItem[] = [
  {
    id: 'demo-1',
    title: 'Demo: Crypto liquidity thins into weekend open',
    summary:
      'Fictional desk note — spot books show quieter two-way flow; treat as sample copy only.',
    source: 'TradeLens Demo Wire',
    topic: 'crypto',
    publishedAt: new Date(Date.now() - 3600_000).toISOString(),
    fictional: true,
  },
  {
    id: 'demo-2',
    title: 'Demo: Macro calendar — CPI print in focus',
    summary:
      'Fictional preview of a CPI release week. Numbers here are placeholders for UI demos.',
    source: 'TradeLens Demo Wire',
    topic: 'macro',
    publishedAt: new Date(Date.now() - 7200_000).toISOString(),
    fictional: true,
  },
  {
    id: 'demo-3',
    title: 'Demo: Equity futures steady after tech rebound',
    summary:
      'Sample markets headline. Not sourced from a live feed — labeled fictional in the UI.',
    source: 'TradeLens Demo Wire',
    topic: 'markets',
    publishedAt: new Date(Date.now() - 5400_000).toISOString(),
    fictional: true,
  },
  {
    id: 'demo-4',
    title: 'Demo: Dollar softens vs G10 in quiet session',
    summary: 'Illustrative FX blurb for the Brief panel filter tests.',
    source: 'TradeLens Demo Wire',
    topic: 'macro',
    publishedAt: new Date(Date.now() - 9000_000).toISOString(),
    fictional: true,
  },
  {
    id: 'demo-5',
    title: 'Demo: Gold holds range ahead of real-yield move',
    summary: 'Commodity-flavored fictional brief used when NEWSAPI_KEY is absent.',
    source: 'TradeLens Demo Wire',
    topic: 'markets',
    publishedAt: new Date(Date.now() - 11_000_000).toISOString(),
    fictional: true,
  },
  {
    id: 'demo-6',
    title: 'Demo: Solana ecosystem conference buzz (sample)',
    summary: 'Crypto topic filter sample — entirely fictional.',
    source: 'TradeLens Demo Wire',
    topic: 'crypto',
    publishedAt: new Date(Date.now() - 15_000_000).toISOString(),
    fictional: true,
  },
  {
    id: 'demo-7',
    title: 'Demo: Desk risk note — correlation spike watch',
    summary: 'General topic sample for Brief filters.',
    source: 'TradeLens Demo Wire',
    topic: 'general',
    publishedAt: new Date(Date.now() - 20_000_000).toISOString(),
    fictional: true,
  },
];

export function filterDemoNews(topic?: string): NewsItem[] {
  if (!topic || topic === 'all') return [...DEMO_NEWS];
  return DEMO_NEWS.filter((n) => n.topic === topic);
}

export async function getNews(topic?: string): Promise<{ items: NewsItem[]; mode: 'demo' | 'newsapi' }> {
  const key = process.env.NEWSAPI_KEY?.trim();
  if (!key) {
    return { items: filterDemoNews(topic), mode: 'demo' };
  }
  try {
    const q =
      topic === 'crypto'
        ? 'crypto OR bitcoin OR ethereum'
        : topic === 'macro'
          ? 'inflation OR fed OR CPI OR rates'
          : topic === 'markets'
            ? 'stocks OR equities OR nasdaq OR "s&p"'
            : 'markets OR finance';
    const url = `https://newsapi.org/v2/everything?q=${encodeURIComponent(q)}&language=en&sortBy=publishedAt&pageSize=12&apiKey=${key}`;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 5000);
    const res = await fetch(url, { signal: ctrl.signal });
    clearTimeout(timer);
    if (!res.ok) return { items: filterDemoNews(topic), mode: 'demo' };
    const data = (await res.json()) as {
      articles?: {
        title?: string;
        description?: string;
        source?: { name?: string };
        publishedAt?: string;
        url?: string;
      }[];
    };
    const items: NewsItem[] = (data.articles ?? [])
      .filter((a) => a.title)
      .map((a, i) => ({
        id: `live-${i}-${a.publishedAt ?? i}`,
        title: a.title!,
        summary: a.description ?? '',
        source: a.source?.name ?? 'NewsAPI',
        topic: (topic as NewsItem['topic']) || 'general',
        publishedAt: a.publishedAt ?? new Date().toISOString(),
        url: a.url,
        fictional: false,
      }));
    if (items.length === 0) return { items: filterDemoNews(topic), mode: 'demo' };
    return { items, mode: 'newsapi' };
  } catch {
    return { items: filterDemoNews(topic), mode: 'demo' };
  }
}
