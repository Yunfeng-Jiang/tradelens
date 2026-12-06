import type { SymbolId, SymbolMeta } from './types.js';

export const SYMBOLS: SymbolMeta[] = [
  { id: 'BTC', displayName: 'Bitcoin', category: 'crypto', decimals: 2, liveCapable: true },
  { id: 'ETH', displayName: 'Ethereum', category: 'crypto', decimals: 2, liveCapable: true },
  { id: 'SOL', displayName: 'Solana', category: 'crypto', decimals: 2, liveCapable: true },
  { id: 'EURUSD', displayName: 'EUR/USD', category: 'fx', decimals: 5, liveCapable: false },
  { id: 'GBPUSD', displayName: 'GBP/USD', category: 'fx', decimals: 5, liveCapable: false },
  { id: 'USDJPY', displayName: 'USD/JPY', category: 'fx', decimals: 3, liveCapable: false },
  { id: 'XAUUSD', displayName: 'Gold', category: 'commodity', decimals: 2, liveCapable: false },
  { id: 'SPX', displayName: 'S&P 500', category: 'index', decimals: 2, liveCapable: false },
  { id: 'NDX', displayName: 'Nasdaq 100', category: 'index', decimals: 2, liveCapable: false },
];

export const SYMBOL_MAP: Record<SymbolId, SymbolMeta> = Object.fromEntries(
  SYMBOLS.map((s) => [s.id, s]),
) as Record<SymbolId, SymbolMeta>;

export const BINANCE_SYMBOL: Partial<Record<SymbolId, string>> = {
  BTC: 'BTCUSDT',
  ETH: 'ETHUSDT',
  SOL: 'SOLUSDT',
};

export const COINBASE_PRODUCT: Partial<Record<SymbolId, string>> = {
  BTC: 'BTC-USD',
  ETH: 'ETH-USD',
  SOL: 'SOL-USD',
};

/** Base prices for synthetic seeds — approximate mid-2020s levels for realism. */
export const SYNTHETIC_BASE: Record<SymbolId, number> = {
  BTC: 67500,
  ETH: 3450,
  SOL: 178,
  EURUSD: 1.085,
  GBPUSD: 1.275,
  USDJPY: 149.5,
  XAUUSD: 2650,
  SPX: 5950,
  NDX: 21000,
};

export function isSymbolId(value: string): value is SymbolId {
  return value in SYMBOL_MAP;
}
