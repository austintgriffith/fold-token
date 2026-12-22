import { POOL_KEY } from "./swap";
import type { Pool, PoolName } from "./types";
import { type Address, type Hex, encodeAbiParameters, parseAbiParameters } from "viem";

const USDC = "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48";
/** The two FOLD pools with real volume. Both: 0.3% to LPs, tick spacing 60, no hooks, FOLD is currency1. */
export const POOLS = {
  ETH: {
    id: "0x909e4a022a7505d44b19b36fe76ee18567379ee4c9697438acde2e159c006c32",
    key: POOL_KEY,
    decimals: 18,
  },
  USDC: {
    id: "0x53fe4b18518342d4a54253d25e01c2a4637255fa399a101cc406097e70d54247",
    key: { ...POOL_KEY, currency0: USDC as Address },
    decimals: 6,
  },
} as const satisfies Record<PoolName, unknown>;

const SPACING = 60;
const MAX_TICK = 887220;
export const tickToS = (tick: number) => 1.0001 ** (tick / 2);
export const x96ToS = (x96: bigint | string) => Number(x96) / 2 ** 96;
const toTick = (s: number) => (2 * Math.log(s)) / Math.log(1.0001);
const snap = (tick: number) => Math.max(-MAX_TICK, Math.min(MAX_TICK, Math.round(tick / SPACING) * SPACING));

/** Raw token amounts held by `liquidity` between two pool prices: [other token, FOLD]. */
export const amountsAt = (liquidity: number, s: number, sLower: number, sUpper: number): [number, number] => {
  const at = Math.min(Math.max(s, sLower), sUpper);
  return [liquidity * (1 / at - 1 / sUpper), liquidity * (at - sLower)];
};

/** Slider stops, wide to tight. The number is how far FOLD can move: 2 means from half to double. 0 is no limit. */
export const WIDTHS = [0, 4, 3, 2.5, 2, 1.75, 1.5, 1.35, 1.25, 1.15, 1.1] as const;

/**
 * Ticks for a range around the current price, or for FOLD only, just above it.
 * FOLD getting more expensive moves the tick down, so "above the price" is below the tick.
 */
export const ticksFor = (s: number, width: number, foldOnly: boolean) => {
  const now = toTick(s);
  const span = width ? Math.log(width) / Math.log(1.0001) : Infinity;
  const upper = foldOnly ? Math.floor(now / SPACING) * SPACING : snap(now + span);
  const lower = Math.min(snap((foldOnly ? upper : now) - span), upper - SPACING);
  return { lower, upper };
};

/** Dollar price of FOLD at a pool price. */
export const foldUsdAt = (pool: Pool, s: number) =>
  (pool.quoteUsd[1] * 10 ** (18 - POOLS[pool.name].decimals)) / s ** 2;

export const poolUsd = (pool: Pool, [quote, fold]: [number, number], when: 0 | 1) =>
  (quote / 10 ** POOLS[pool.name].decimals) * pool.quoteUsd[when] + (fold / 1e18) * pool.foldUsd[when];

/** What `dollars` put in at the first sample would have earned by the last one, by replaying the pool's real fees. */
export const replay = (pool: Pool, dollars: number, width: number, foldOnly: boolean) => {
  const { s, fee, liquidity: poolLiquidity } = pool.history;
  const ticks = ticksFor(s[0], width, foldOnly);
  const [lower, upper] = [tickToS(ticks.lower), tickToS(ticks.upper)];
  const mine = dollars / poolUsd(pool, amountsAt(1, s[0], lower, upper), 0);
  const inside = (x: number) => (x >= lower && x < upper ? 0.5 : 0);
  let fees = 0;
  let active = 0;
  for (let i = 1; i < s.length; i++) {
    const share = inside(s[i - 1]) + inside(s[i]);
    active += share;
    // Our money joins the pool, so the same fees are split more ways.
    fees += share * fee[i] * mine * (poolLiquidity[i] / (poolLiquidity[i] + mine));
  }
  return {
    fees,
    active: active / (s.length - 1),
    endValue: poolUsd(pool, amountsAt(mine, s[s.length - 1], lower, upper), 1),
    /** The same tokens left alone in a wallet. */
    held: poolUsd(pool, amountsAt(mine, s[0], lower, upper), 1),
  };
};

const words = parseAbiParameters("bytes, bytes[]");
const mintParams = [
  {
    type: "tuple",
    components: [
      { type: "address", name: "currency0" },
      { type: "address", name: "currency1" },
      { type: "uint24", name: "fee" },
      { type: "int24", name: "tickSpacing" },
      { type: "address", name: "hooks" },
    ],
  },
  ...parseAbiParameters("int24, int24, uint256, uint128, uint128, address, bytes"),
] as const;

/** MINT_POSITION, SETTLE_PAIR (pay both), SWEEP (unused ETH back to the owner). FOLD/ETH pool. */
export const encodeMint = (
  ticks: { lower: number; upper: number },
  liquidity: bigint,
  ethMax: bigint,
  foldMax: bigint,
  owner: Address,
): Hex => {
  const { currency0, currency1 } = POOL_KEY;
  return encodeAbiParameters(words, [
    "0x020d14",
    [
      encodeAbiParameters(mintParams, [POOL_KEY, ticks.lower, ticks.upper, liquidity, ethMax, foldMax, owner, "0x"]),
      encodeAbiParameters(parseAbiParameters("address, address"), [currency0, currency1]),
      encodeAbiParameters(parseAbiParameters("address, address"), [currency0, owner]),
    ],
  ]);
};

/** Fees only: DECREASE_LIQUIDITY by zero, then TAKE_PAIR. */
export const encodeCollect = (pool: PoolName, id: bigint, owner: Address): Hex =>
  encodeAbiParameters(words, [
    "0x0111",
    [
      encodeAbiParameters(parseAbiParameters("uint256, uint256, uint128, uint128, bytes"), [id, 0n, 0n, 0n, "0x"]),
      encodeTake(pool, owner),
    ],
  ]);

/** Everything out, fees included: BURN_POSITION, then TAKE_PAIR. */
export const encodeRemove = (pool: PoolName, id: bigint, quoteMin: bigint, foldMin: bigint, owner: Address): Hex =>
  encodeAbiParameters(words, [
    "0x0311",
    [
      encodeAbiParameters(parseAbiParameters("uint256, uint128, uint128, bytes"), [id, quoteMin, foldMin, "0x"]),
      encodeTake(pool, owner),
    ],
  ]);

const encodeTake = (pool: PoolName, owner: Address) =>
  encodeAbiParameters(parseAbiParameters("address, address, address"), [
    POOLS[pool].key.currency0,
    POOLS[pool].key.currency1,
    owner,
  ]);
