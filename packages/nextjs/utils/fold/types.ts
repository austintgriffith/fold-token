export type Range = "1D" | "1W" | "1M" | "ALL";
export type Candle = { time: number; open: number; high: number; low: number; close: number; volume: number };
export type Market = {
  price: number;
  ethPrice: number;
  change24h: number;
  volume24h: number;
  liquidity: number;
  marketCap?: number;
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

export type NetworkNode = { operator: string; owner: string; active: boolean; tickets: number };
/** One job on the network. Interfold calls it an E3. */
export type Job = {
  number: number;
  startedAt: number;
  /** 1 to 4 running, 5 done, 6 failed. */
  stage: number;
  /** Nodes picked for it. */
  nodes: string[];
  /** USDS each node earned. */
  pay: number;
};
export type Proposal = {
  id: string;
  title: string;
  summary: string;
  /** Aragon: 0 active, 1 canceled, 2 executed, 3 ready to advance, 4 expired. */
  state: number;
  startsAt: number;
  endsAt: number;
  phase: "soon" | "open" | "closed";
  /** Yes, no, abstain. Only shares are meaningful. */
  tally: number[];
  /** Timestamp that voting power is read at. */
  snapshot: number;
};
export type Network = {
  nodes: NetworkNode[];
  jobs: Job[];
  proposals: Proposal[];
  bonded: string;
  voteLocked: string;
  requiredBond: string;
  /** Dollars per ticket, from the sUSDS rate. */
  ticketUsd: number;
};
export type Operator = {
  nodes: (NetworkNode & {
    registered: boolean;
    exitingBond: string;
    claimableBond: string;
    claimableTickets: string;
  })[];
  rewards: { id: string; number: number; amount: string }[];
  votes: string;
  lockVotes: string;
  delegate: string;
};
