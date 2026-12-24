import { POOL_KEYS } from "./swap";
import type { Pool, PoolName } from "./types";
import { type Address, type Hex, encodeAbiParameters, parseAbiParameters } from "viem";

/** The two FOLD pools with real volume. Both: 0.3% to LPs, tick spacing 60, no hooks, FOLD is currency1. */
export const POOLS = {
  ETH: {
    id: "0x909e4a022a7505d44b19b36fe76ee18567379ee4c9697438acde2e159c006c32",
    key: POOL_KEYS.ETH,
    decimals: 18,
  },
  USDC: {
    id: "0x53fe4b18518342d4a54253d25e01c2a4637255fa399a101cc406097e70d54247",
    key: POOL_KEYS.USDC,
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

/** How far FOLD may fall and rise before the position stops earning, as natural logs. 0 is no move, Infinity no limit. */
export type Moves = { down: number; up: number };
export type Ticks = { lower: number; upper: number };

/**
 * FOLD getting more expensive moves the tick down, so `up` sets the lower tick and `down` the upper one.
 * With no room below the price the position is all FOLD. With no room above, all the other token.
 */
export const ticksFor = (s: number, { down, up }: Moves): Ticks => {
  const now = toTick(s);
  const below = Math.floor(now / SPACING) * SPACING;
  const above = below + SPACING;
  // Sitting on a tick, one side would get no room and need none of that token. Step out one more.
  const lowest = now - below < 1 ? below - SPACING : below;
  const highest = above - now < 1 ? above + SPACING : above;
  const ticks = (move: number) => move / Math.log(1.0001);
  if (!down) return { lower: Math.min(snap(below - ticks(up)), below - SPACING), upper: below };
  if (!up) return { lower: above, upper: Math.max(snap(above + ticks(down)), above + SPACING) };
  return { lower: Math.min(snap(now - ticks(up)), lowest), upper: Math.max(snap(now + ticks(down)), highest) };
};

/** Dollar price of FOLD at a pool price. */
export const foldUsdAt = (pool: Pool, s: number) =>
  (pool.quoteUsd[1] * 10 ** (18 - POOLS[pool.name].decimals)) / s ** 2;

export const poolUsd = (pool: Pool, [quote, fold]: [number, number], when: 0 | 1) =>
  (quote / 10 ** POOLS[pool.name].decimals) * pool.quoteUsd[when] + (fold / 1e18) * pool.foldUsd[when];

// The most the price may move against the plan while the transaction waits.
const DRIFT = 0.01;
export const UP = 1 + DRIFT / 2; // on s, the square root of the price
export const DOWN = 1 - DRIFT / 2;
// The token you typed never goes more than this over what you typed.
const OVER = 1.05;
const MAX_UINT128 = 2 ** 128;

export type Target = { token: "FOLD" | "ETH"; amount: bigint };
export type Plan = { ticks: Ticks; liquidity: bigint; fold: bigint; ethMax: bigint; foldMax: bigint };

/** The FOLD/ETH position that uses `target` at price `s`, and the most it may cost. Nothing if the range can't take it. */
export const planAdd = (target: Target, foldBalance: bigint, s: number, moves: Moves): Plan | undefined => {
  const ticks = ticksFor(s, moves);
  const [lower, upper] = [tickToS(ticks.lower), tickToS(ticks.upper)];
  const [ethPer, foldPer] = amountsAt(1, s, lower, upper);
  const per = target.token === "FOLD" ? foldPer : ethPer;
  // A hair under, so rounding never asks for more than was typed.
  const liquidity = (Number(target.amount) / per) * (1 - 1e-9);
  if (!(per > 0) || !(liquidity >= 1 && liquidity < MAX_UINT128)) return undefined;
  const cap = (token: Target["token"], most: number) =>
    BigInt(Math.ceil(token === target.token ? Math.min(most, Number(target.amount) * OVER) : most));
  const fold = BigInt(Math.ceil(foldPer * liquidity));
  const foldMax = fold && cap("FOLD", amountsAt(liquidity, s * UP, lower, upper)[1] * (1 + 1e-9));
  return {
    ticks,
    liquidity: BigInt(Math.floor(liquidity)),
    fold,
    ethMax: cap("ETH", amountsAt(liquidity, s * DOWN, lower, upper)[0] * (1 + 1e-9)),
    foldMax: foldMax > foldBalance && fold <= foldBalance ? foldBalance : foldMax,
  };
};

type Path = Pool["history"]["path"];

/** Joins trades that push the price the same way with the same liquidity. Smaller to send, same fees. */
export const joinTrades = (trades: { s: number; liquidity: number }[]): Path => {
  const path: Path = { s: [], liquidity: [] };
  for (const t of trades) {
    const s = Number(t.s.toPrecision(7));
    const liquidity = Number(t.liquidity.toPrecision(3));
    const n = path.s.length;
    const sameWay = n > 1 && s > path.s[n - 1] === path.s[n - 1] > path.s[n - 2];
    if (sameWay && liquidity === path.liquidity[n - 1]) path.s[n - 1] = s;
    else {
      path.s.push(s);
      path.liquidity.push(liquidity);
    }
  }
  return path;
};

const LP_FEE = 0.003;

/** What `dollars` put in at the first sample would have earned by the last one, by replaying every trade in the pool. */
export const replay = (pool: Pool, dollars: number, moves: Moves) => {
  const { s, path } = pool.history;
  const first = s[0];
  const last = s[s.length - 1];
  const ticks = ticksFor(first, moves);
  const [lower, upper] = [tickToS(ticks.lower), tickToS(ticks.upper)];
  const mine = dollars / poolUsd(pool, amountsAt(1, first, lower, upper), 0);
  const quoteUsd = (pool.quoteUsd[0] + pool.quoteUsd[1]) / 2 / 10 ** POOLS[pool.name].decimals;
  let fees = 0;
  let from = first;
  path.s.forEach((to, i) => {
    const low = Math.max(Math.min(from, to), lower);
    const high = Math.min(Math.max(from, to), upper);
    if (low < high) {
      // What traders paid in to push the price across our part of the range.
      const paidIn = mine * (1 / low - 1 / high) * quoteUsd;
      // Our money joins the pool, so the same trades are split more ways.
      fees += LP_FEE * paidIn * (path.liquidity[i] / (path.liquidity[i] + mine));
    }
    from = to;
  });
  const start = amountsAt(mine, first, lower, upper);
  return {
    fees,
    active: s.filter(x => x >= lower && x < upper).length / s.length,
    endValue: poolUsd(pool, amountsAt(mine, last, lower, upper), 1),
    /** The same tokens left alone in a wallet. */
    held: poolUsd(pool, start, 1),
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
export const encodeMint = (ticks: Ticks, liquidity: bigint, ethMax: bigint, foldMax: bigint, owner: Address): Hex => {
  const { currency0, currency1 } = POOL_KEYS.ETH;
  return encodeAbiParameters(words, [
    "0x020d14",
    [
      encodeAbiParameters(mintParams, [
        POOL_KEYS.ETH,
        ticks.lower,
        ticks.upper,
        liquidity,
        ethMax,
        foldMax,
        owner,
        "0x",
      ]),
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
