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
