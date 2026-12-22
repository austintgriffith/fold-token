export type Range = "1D" | "1W" | "1M" | "ALL";
export type Candle = { time: number; open: number; high: number; low: number; close: number; volume: number };
export type Market = {
  price: number;
  ethPrice: number;
  change24h: number;
  volume24h: number;
  liquidity: number;
  candles: Candle[];
};
export type VoteLock = { id: string; amount: string; voting: boolean };
export type Exit = { id: string; amount: string; readyAt: number; ready: boolean };
/** Token amounts are base units (18 decimals) as strings, so no precision is lost on the way to the browser. */
export type Position = {
  address: string;
  sellable: string;
  walletLocked: string;
  unlocksPerDay: number;
  unlockedBy: number;
  bonded: string;
  cooldownDays: number;
  voteLocks: VoteLock[];
  exits: Exit[];
};

export type PoolName = "ETH" | "USDC";
/** Prices as the pool stores them: s = sqrt(raw FOLD per raw unit of the other token). FOLD up means s down. */
export type PoolHistory = {
  /** Pool price every two hours, oldest first. */
  s: number[];
  /** Every turn the price took, trade by trade: where it went and the liquidity it went through. */
  path: { s: number[]; liquidity: number[] };
};
export type Pool = {
  name: PoolName;
  id: `0x${string}`;
  size: number;
  volume24h: number;
  volume30d: number;
  fees30d: number;
  /** Dollar prices at the first and last sample. */
  foldUsd: [number, number];
  quoteUsd: [number, number];
  history: PoolHistory;
  /** Liquidity between each pair of ticks, near the current price. */
  depth: { from: number; to: number; liquidity: number }[];
};
export type LpPosition = {
  id: string;
  pool: PoolName;
  tickLower: number;
  tickUpper: number;
  liquidity: string;
  sqrtPriceX96: string;
  /** Uncollected fees, base units. */
  feeQuote: string;
  feeFold: string;
};
