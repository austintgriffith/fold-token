import {
  type Moves,
  POOLS,
  amountsAt,
  encodeCollect,
  encodeMint,
  encodeRemove,
  joinTrades,
  planAdd,
  replay,
  tickToS,
  ticksFor,
} from "./liquidity";
import { metadataUrl, phaseOf } from "./metadata";
import { encodeSwap, permitTypedData } from "./swap";
import type { Pool } from "./types";
import { decodeAbiParameters, parseAbiParameters, parseEther } from "viem";
import { describe, expect, test } from "vitest";

const RICH = parseEther("1000000000");
const OWNER = "0x000000000000000000000000000000000000dEaD";
const move = (pct: number) => Math.log(1 + pct / 100);
const wide: Moves = { down: move(50), up: move(50) };

describe("range", () => {
  test("has room on both sides, even exactly on a tick", () => {
    for (const tick of [100800, 100800.5, 100801, 100859.5, 100830, -60])
      for (const step of [0.0001, 0.01, 1]) {
        const s = tickToS(tick);
        const { lower, upper } = ticksFor(s, { down: step, up: step });
        const [eth, fold] = amountsAt(1, s, tickToS(lower), tickToS(upper));
        expect(Math.abs(lower % 60) + Math.abs(upper % 60)).toBe(0);
        expect(eth).toBeGreaterThan(0);
        expect(fold).toBeGreaterThan(0);
      }
  });
  test("one-sided ranges need one token", () => {
    const s = tickToS(100830);
    const amount = parseEther("100");
    // The price can dip into a FOLD-only range while the transaction waits, so allow a sliver of ETH.
    const { ethMax } = planAdd({ token: "FOLD", amount }, RICH, s, { down: 0, up: 1 })!;
    expect((Number(ethMax) * s ** 2) / Number(amount)).toBeLessThan(0.02);
    expect(planAdd({ token: "ETH", amount }, RICH, s, { down: 1, up: 0 })).toMatchObject({ fold: 0n, foldMax: 0n });
  });
});

describe("spending limits", () => {
  const amount = parseEther("100");
  test("the typed token never goes more than 5% over", () => {
    for (const tick of [100800, 100801, 100830, 100859])
      for (const up of [0.0001, 0.01, 0.1, 1])
        for (const token of ["FOLD", "ETH"] as const) {
          const plan = planAdd({ token, amount }, RICH, tickToS(tick), { down: 0.3, up })!;
          const most = token === "FOLD" ? plan.foldMax : plan.ethMax;
          expect(Number(most) / Number(amount)).toBeLessThanOrEqual(1.05 + 1e-9);
          expect(Number(most) / Number(amount)).toBeGreaterThan(1 - 1e-6);
        }
  });
  test("never asks for more FOLD than the wallet has", () => {
    expect(planAdd({ token: "FOLD", amount }, amount, tickToS(100830), wide)!.foldMax).toBe(amount);
  });
  test("no plan when the range can't take the token", () => {
    const s = tickToS(100830);
    expect(planAdd({ token: "ETH", amount }, RICH, s, { down: 0, up: 1 })).toBeUndefined();
    expect(planAdd({ token: "FOLD", amount: 0n }, RICH, s, wide)).toBeUndefined();
  });
});

describe("encoding", () => {
  const unpack = (hex: `0x${string}`) => decodeAbiParameters(parseAbiParameters("bytes, bytes[]"), hex);
  test("mint carries the plan", () => {
    const plan = planAdd({ token: "FOLD", amount: parseEther("5") }, RICH, tickToS(100830), wide)!;
    const [actions, params] = unpack(encodeMint(plan.ticks, plan.liquidity, plan.ethMax, plan.foldMax, OWNER));
    expect(actions).toBe("0x020d14");
    const mint = decodeAbiParameters(
      parseAbiParameters(
        "(address, address, uint24, int24, address), int24, int24, uint256, uint128, uint128, address, bytes",
      ),
      params[0],
    );
    expect(mint.slice(1, 7)).toEqual([
      plan.ticks.lower,
      plan.ticks.upper,
      plan.liquidity,
      plan.ethMax,
      plan.foldMax,
      OWNER,
    ]);
  });
  test("collect takes no liquidity, remove burns with minimums", () => {
    const [collect, c] = unpack(encodeCollect("USDC", 7n, OWNER));
    expect(collect).toBe("0x0111");
    expect(decodeAbiParameters(parseAbiParameters("uint256, uint256"), c[0])).toEqual([7n, 0n]);
    const [remove, r] = unpack(encodeRemove("USDC", 7n, 11n, 22n, OWNER));
    expect(remove).toBe("0x0311");
    expect(decodeAbiParameters(parseAbiParameters("uint256, uint128, uint128"), r[0])).toEqual([7n, 11n, 22n]);
    expect(decodeAbiParameters(parseAbiParameters("address, address, address"), r[1])).toEqual([
      POOLS.USDC.key.currency0,
      POOLS.USDC.key.currency1,
      OWNER,
    ]);
  });
  test("swap carries the amount in and the minimum out", () => {
    const hex = encodeSwap("ETH", true, 123456789n, 987654321n);
    expect(hex).toContain((123456789).toString(16).padStart(64, "0"));
    expect(hex).toContain((987654321).toString(16).padStart(64, "0"));
  });
  test("swap pays in and takes out the right tokens", () => {
    const pair = (hex: `0x${string}`) => decodeAbiParameters(parseAbiParameters("address, uint256"), hex);
    for (const coin of ["ETH", "USDC"] as const) {
      const { currency0, currency1 } = POOLS[coin].key;
      const [, buy] = unpack(encodeSwap(coin, true, 5n, 6n));
      expect([pair(buy[1]), pair(buy[2])]).toEqual([
        [currency0, 5n],
        [currency1, 6n],
      ]);
      const [, sell] = unpack(encodeSwap(coin, false, 5n, 6n));
      expect([pair(sell[1]), pair(sell[2])]).toEqual([
        [currency1, 5n],
        [currency0, 6n],
      ]);
    }
  });
  test("a permit covers only the token being spent", () => {
    const { USDC, ETH } = POOLS;
    expect(permitTypedData(5n, 0, 9n, OWNER, USDC.key.currency0).message.details).toMatchObject({
      token: USDC.key.currency0,
      amount: 5n,
    });
    expect(permitTypedData(5n, 0, 9n).message.details.token).toBe(ETH.key.currency1);
  });
});

describe("fee replay", () => {
  const start = tickToS(100830);
  // Liquidity changes in the middle of a run in one direction.
  const trades = Array.from({ length: 60 }, (_, i) => ({
    s: start * (1 + 0.004 * ((i % 20) - 10)),
    liquidity: i % 7 < 3 ? 1e21 : 9e21,
  }));
  const pool = (path: Pool["history"]["path"]) =>
    ({ name: "ETH", foldUsd: [0.02, 0.02], quoteUsd: [2000, 2000], history: { s: [start, start], path } }) as Pool;
  test("joined trades earn the same as every trade alone", () => {
    const every = { s: trades.map(t => t.s), liquidity: trades.map(t => t.liquidity) };
    const joined = joinTrades(trades);
    expect(joined.s.length).toBeLessThan(every.s.length);
    for (const pct of [2, 10, 100]) {
      const moves = { down: move(pct), up: move(pct) };
      const want = replay(pool(every), 1_000_000, moves).fees;
      expect(want).toBeGreaterThan(0);
      expect(replay(pool(joined), 1_000_000, moves).fees / want).toBeCloseTo(1, 4);
    }
  });
});

describe("proposals", () => {
  test("only bare IPFS ids become links", () => {
    const cid = "bafkreiblsmjorxl6rrzcmvmbtrkf7qvvfhd4qukuaqtl6fmz6yygfiwzke";
    expect(metadataUrl(`ipfs://${cid}`)).toBe(`https://gateway.pinata.cloud/ipfs/${cid}`);
    for (const bad of [
      "http://169.254.169.254/latest",
      `https://x.y/${cid}`,
      `ipfs://${cid}/../../x`,
      "ipfs://a@b",
      "",
    ])
      expect(metadataUrl(bad)).toBeUndefined();
  });
  test("a ballot is open only between its dates", () => {
    expect([5, 10, 19, 20].map(now => phaseOf(0, 10, 20, now))).toEqual(["soon", "open", "open", "closed"]);
    expect(phaseOf(2, 10, 20, 15)).toBe("closed");
  });
});
