import {
  atrLike,
  closesOf,
  ema,
  lastDefined,
  macd,
  rsi,
  sma,
} from '../shared/indicators.js';
import type { Candle, DeskMemo, SymbolId, Timeframe } from '../shared/types.js';

function swingPoints(candles: Candle[], lookback = 5): { highs: number[]; lows: number[] } {
  const highs: number[] = [];
  const lows: number[] = [];
  for (let i = lookback; i < candles.length - lookback; i++) {
    const h = candles[i]!.high;
    const l = candles[i]!.low;
    let isHigh = true;
    let isLow = true;
    for (let j = 1; j <= lookback; j++) {
      if (candles[i - j]!.high >= h || candles[i + j]!.high >= h) isHigh = false;
      if (candles[i - j]!.low <= l || candles[i + j]!.low <= l) isLow = false;
    }
    if (isHigh) highs.push(h);
    if (isLow) lows.push(l);
  }
  return { highs, lows };
}

function formatNum(n: number | null, digits = 2): string {
  if (n == null || Number.isNaN(n)) return 'n/a';
  return n.toFixed(digits);
}

/**
 * Local heuristic research memo. Never invents prices — all levels from series.
 * Optional OPENAI_API_KEY may rewrite prose only (caller handles that).
 */
export function buildDeskMemo(
  symbol: SymbolId,
  timeframe: Timeframe,
  candles: Candle[],
): DeskMemo {
  const disclaimer =
    'Research memo only — not trading advice. TradeLens does not place orders.';

  if (candles.length < 5) {
    return {
      symbol,
      timeframe,
      generatedAt: Date.now(),
      mode: 'local',
      disclaimer,
      trend: 'Insufficient history to assess trend.',
      keyLevels: { support: [], resistance: [] },
      momentum: 'Insufficient history to assess momentum.',
      volatility: 'Insufficient history to assess volatility.',
      invalidation: 'Need more bars before defining invalidation.',
      metrics: {
        lastClose: candles[candles.length - 1]?.close ?? 0,
        sma20: null,
        sma50: null,
        ema21: null,
        rsi14: null,
        macd: null,
        atrLike: null,
        swingHigh: null,
        swingLow: null,
      },
      prose:
        'Series too short for a full desk memo. Load more history or switch timeframe.',
    };
  }

  const closes = closesOf(candles);
  const lastClose = closes[closes.length - 1]!;
  const sma20Arr = sma(closes, 20);
  const sma50Arr = sma(closes, 50);
  const ema21Arr = ema(closes, 21);
  const rsiArr = rsi(closes, 14);
  const macdArr = macd(closes);
  const atrArr = atrLike(candles, 14);

  const sma20 = lastDefined(sma20Arr);
  const sma50 = lastDefined(sma50Arr);
  const ema21 = lastDefined(ema21Arr);
  const rsi14 = lastDefined(rsiArr);
  const macdLast = lastDefined(macdArr);
  const atr = lastDefined(atrArr);

  const { highs, lows } = swingPoints(candles);
  const swingHigh = highs.length ? Math.max(...highs.slice(-3)) : Math.max(...candles.map((c) => c.high));
  const swingLow = lows.length ? Math.min(...lows.slice(-3)) : Math.min(...candles.map((c) => c.low));

  let trend: string;
  if (sma20 != null && sma50 != null) {
    if (lastClose > sma20 && sma20 > sma50) trend = 'Uptrend — price above SMA20, SMA20 above SMA50.';
    else if (lastClose < sma20 && sma20 < sma50)
      trend = 'Downtrend — price below SMA20, SMA20 below SMA50.';
    else trend = 'Mixed / range — SMA stack is compressed or conflicting.';
  } else if (sma20 != null) {
    trend = lastClose >= sma20 ? 'Bias up vs SMA20 (SMA50 not ready).' : 'Bias down vs SMA20 (SMA50 not ready).';
  } else {
    trend = 'Trend undefined — not enough bars for SMAs.';
  }

  const support = [swingLow, sma50, sma20]
    .filter((v): v is number => v != null && v < lastClose)
    .sort((a, b) => b - a)
    .slice(0, 3);
  const resistance = [swingHigh, sma20, sma50]
    .filter((v): v is number => v != null && v > lastClose)
    .sort((a, b) => a - b)
    .slice(0, 3);

  let momentum: string;
  if (rsi14 != null && macdLast?.hist != null) {
    const rsiLabel = rsi14 >= 70 ? 'overbought zone' : rsi14 <= 30 ? 'oversold zone' : 'mid-range';
    const macdLabel = macdLast.hist >= 0 ? 'MACD hist positive' : 'MACD hist negative';
    momentum = `RSI14 ${formatNum(rsi14, 1)} (${rsiLabel}); ${macdLabel}.`;
  } else {
    momentum = 'Momentum indicators still warming up.';
  }

  const atrPct = atr != null && lastClose ? (atr / lastClose) * 100 : null;
  const volatility =
    atrPct == null
      ? 'Volatility n/a.'
      : atrPct > 3
        ? `Elevated — ATR≈${formatNum(atr)} (${formatNum(atrPct, 2)}% of price).`
        : atrPct > 1.2
          ? `Moderate — ATR≈${formatNum(atr)} (${formatNum(atrPct, 2)}% of price).`
          : `Quiet — ATR≈${formatNum(atr)} (${formatNum(atrPct, 2)}% of price).`;

  let invalidation: string;
  if (trend.startsWith('Uptrend') && swingLow)
    invalidation = `Thesis weakens on a sustained break below ${formatNum(swingLow)} (recent swing low).`;
  else if (trend.startsWith('Downtrend') && swingHigh)
    invalidation = `Thesis weakens on a sustained break above ${formatNum(swingHigh)} (recent swing high).`;
  else
    invalidation = `Range thesis weakens on a close outside ${formatNum(swingLow)}–${formatNum(swingHigh)}.`;

  const prose = [
    `${symbol} ${timeframe}: ${trend}`,
    `Last ${formatNum(lastClose)}. ${momentum}`,
    `Vol: ${volatility}`,
    `Supports: ${support.map((s) => formatNum(s)).join(', ') || 'n/a'}. Resistances: ${resistance.map((s) => formatNum(s)).join(', ') || 'n/a'}.`,
    invalidation,
  ].join(' ');

  return {
    symbol,
    timeframe,
    generatedAt: Date.now(),
    mode: 'local',
    disclaimer,
    trend,
    keyLevels: { support, resistance },
    momentum,
    volatility,
    invalidation,
    metrics: {
      lastClose,
      sma20,
      sma50,
      ema21,
      rsi14,
      macd:
        macdLast && macdLast.macd != null && macdLast.signal != null && macdLast.hist != null
          ? { macd: macdLast.macd, signal: macdLast.signal, hist: macdLast.hist }
          : null,
      atrLike: atr,
      swingHigh,
      swingLow,
    },
    prose,
  };
}

/** Optionally rewrite prose with OpenAI; levels/metrics stay local. */
export async function maybeRewriteProse(memo: DeskMemo): Promise<DeskMemo> {
  const key = process.env.OPENAI_API_KEY?.trim();
  if (!key) return memo;
  try {
    const res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${key}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'gpt-4o-mini',
        temperature: 0.4,
        messages: [
          {
            role: 'system',
            content:
              'Rewrite the research memo prose more clearly. Do NOT invent prices, levels, or indicator values. Keep it as research, not advice. Return only the rewritten prose paragraph.',
          },
          {
            role: 'user',
            content: JSON.stringify({
              trend: memo.trend,
              momentum: memo.momentum,
              volatility: memo.volatility,
              keyLevels: memo.keyLevels,
              invalidation: memo.invalidation,
              metrics: memo.metrics,
              prose: memo.prose,
            }),
          },
        ],
      }),
    });
    if (!res.ok) return memo;
    const data = (await res.json()) as {
      choices?: { message?: { content?: string } }[];
    };
    const text = data.choices?.[0]?.message?.content?.trim();
    if (!text) return memo;
    return { ...memo, mode: 'openai-prose', prose: text };
  } catch {
    return memo;
  }
}
