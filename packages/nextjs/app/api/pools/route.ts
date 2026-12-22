import { createPublicClient, http, parseAbiItem } from "viem";
import { mainnet } from "viem/chains";
import externalContracts from "~~/contracts/externalContracts";
import { POOLS, x96ToS } from "~~/utils/fold/liquidity";
import { serverRpcUrl } from "~~/utils/fold/server";
import type { Pool, PoolName } from "~~/utils/fold/types";

export const maxDuration = 60;

const { StateView } = externalContracts[1];
const NAMES: PoolName[] = ["ETH", "USDC"];
const BLOCKS_PER_DAY = 7200n;
const STEP = 600n; // two hours
const SAMPLES = Number((30n * BLOCKS_PER_DAY) / STEP);
const Q128 = 2 ** 128;
// How far from the current price to read liquidity: 14,400 ticks is about 4x each way.
const REACH = 14_400;

const gecko = async (path: string) => {
  const res = await fetch(`https://api.geckoterminal.com/api/v2/networks/eth/pools/${path}`, {
    next: { revalidate: 300 },
    signal: AbortSignal.timeout(8_000),
  });
  if (!res.ok) throw new Error(`GeckoTerminal ${res.status}`);
  return (await res.json()).data.attributes;
};

const client = (batch = true) =>
  createPublicClient({
    chain: mainnet,
    transport: http(serverRpcUrl(), {
      batch: batch && { batchSize: 40 },
      timeout: 20_000,
      retryCount: 6,
      retryDelay: 400,
    }),
  });

const POOL_MANAGER = "0x000000000004444c5dc75cB358380D2e3dE08A90";
const SWAP = parseAbiItem(
  "event Swap(bytes32 indexed id, address indexed sender, int128 amount0, int128 amount1, uint160 sqrtPriceX96, uint128 liquidity, int24 tick, uint24 fee)",
);
const CHUNKS = 6n;

/** Every trade since `from`, with runs in the same direction joined up. */
const readPath = async (c: ReturnType<typeof client>, id: `0x${string}`, from: bigint, to: bigint) => {
  const size = (to - from) / CHUNKS + 1n;
  const logs = await Promise.all(
    Array.from({ length: Number(CHUNKS) }, (_, i) => {
      const fromBlock = from + 1n + BigInt(i) * size;
      const end = fromBlock + size - 1n;
      return c.getLogs({
        address: POOL_MANAGER,
        event: SWAP,
        args: { id },
        fromBlock,
        toBlock: end > to ? to : end,
        strict: true,
      });
    }),
  );
  const path = { s: [] as number[], liquidity: [] as number[] };
  for (const { args } of logs.flat()) {
    const s = Number(x96ToS(args.sqrtPriceX96).toPrecision(7));
    const liquidity = Number(Number(args.liquidity).toPrecision(3));
    const n = path.s.length;
    if (n > 1 && s > path.s[n - 1] === path.s[n - 1] > path.s[n - 2]) {
      path.s[n - 1] = s;
      path.liquidity[n - 1] = liquidity;
    } else {
      path.s.push(s);
      path.liquidity.push(liquidity);
    }
  }
  return path;
};

/** Liquidity steps up or down at each used tick. Walk them outward from the current price. */
const readDepth = async (c: ReturnType<typeof client>, id: `0x${string}`) => {
  const [[, tick], liquidity] = await c.multicall({
    allowFailure: false,
    contracts: [
      { ...StateView, functionName: "getSlot0", args: [id] },
      { ...StateView, functionName: "getLiquidity", args: [id] },
    ],
  });
  const word = (t: number) => Math.floor(t / 60) >> 8;
  const from = word(tick - REACH);
  const wordIds = Array.from({ length: word(tick + REACH) - from + 1 }, (_, i) => from + i);
  const bitmaps = await c.multicall({
    allowFailure: false,
    contracts: wordIds.map(w => ({ ...StateView, functionName: "getTickBitmap" as const, args: [id, w] as const })),
  });
  const used = bitmaps.flatMap((bits, i) =>
    Array.from({ length: 256 }, (_, b) => b)
      .filter(b => (bits >> BigInt(b)) & 1n)
      .map(b => (wordIds[i] * 256 + b) * 60),
  );
  // Add both ends of the window, so liquidity that runs past it still shows.
  const ends = [from * 256 * 60, (from + wordIds.length) * 256 * 60];
  const ticks = [...new Set([ends[0], ...used, ends[1]])].sort((a, b) => a - b);
  const nets = await c.multicall({
    allowFailure: false,
    batchSize: 0,
    contracts: ticks.map(t => ({ ...StateView, functionName: "getTickLiquidity" as const, args: [id, t] as const })),
  });
  const net = nets.map(([, n]) => n);
  // Liquidity just above ticks[i], anchored to the live value at the current tick.
  const here = ticks.findLastIndex(t => t <= tick);
  const above: bigint[] = [];
  let l = liquidity;
  for (let i = here; i >= 0; i--) {
    above[i] = l;
    l -= net[i];
  }
  l = liquidity;
  for (let i = here + 1; i < ticks.length; i++) {
    l += net[i];
    above[i] = l;
  }
  return ticks.slice(0, -1).map((t, i) => ({ from: t, to: ticks[i + 1], liquidity: Number(above[i]) }));
};

export async function GET() {
  try {
    const c = client();
    const last = await c.getBlockNumber({ cacheTime: 0 });
    const blocks = Array.from({ length: SAMPLES + 1 }, (_, i) => last - BigInt(SAMPLES - i) * STEP);
    const [rows, depth, paths, stats, days] = await Promise.all([
      Promise.all(
        blocks.map(blockNumber =>
          c.multicall({
            allowFailure: false,
            blockNumber,
            contracts: NAMES.flatMap(
              n =>
                [
                  { ...StateView, functionName: "getSlot0", args: [POOLS[n].id] },
                  { ...StateView, functionName: "getLiquidity", args: [POOLS[n].id] },
                  { ...StateView, functionName: "getFeeGrowthGlobals", args: [POOLS[n].id] },
                ] as const,
            ),
          }),
        ),
      ),
      Promise.all(NAMES.map(n => readDepth(c, POOLS[n].id))),
      // Not batched: together the logs pass viem's 10 MB response limit.
      Promise.all(NAMES.map(n => readPath(client(false), POOLS[n].id, blocks[0], last))),
      Promise.all(NAMES.map(n => gecko(POOLS[n].id))),
      Promise.all(NAMES.map(n => gecko(`${POOLS[n].id}/ohlcv/day?limit=30`))),
    ]);
    const read = (row: (typeof rows)[number], p: number) => ({
      s: x96ToS((row[p * 3] as readonly [bigint, number, number, number])[0]),
      liquidity: Number(row[p * 3 + 1] as bigint),
      growth: row[p * 3 + 2] as readonly [bigint, bigint],
    });
    // Both prices come from the pools themselves, so no outside price feed is involved.
    const foldUsd = rows.map(r => 1e12 / read(r, 1).s ** 2);
    const ethUsd = rows.map((r, i) => foldUsd[i] * read(r, 0).s ** 2);

    const pools: Pool[] = NAMES.map((name, p) => {
      const at = rows.map(r => read(r, p));
      const quoteUsd = name === "ETH" ? ethUsd : foldUsd.map(() => 1);
      const fee = at.map((x, i) => {
        if (!i) return 0;
        const grown = (k: 0 | 1) => Number(BigInt.asUintN(256, x.growth[k] - at[i - 1].growth[k])) / Q128;
        return (grown(0) / 10 ** POOLS[name].decimals) * quoteUsd[i] + (grown(1) / 1e18) * foldUsd[i];
      });
      return {
        name,
        id: POOLS[name].id,
        size: Number(stats[p].reserve_in_usd),
        volume24h: Number(stats[p].volume_usd.h24),
        volume30d: days[p].ohlcv_list.reduce((t: number, d: number[]) => t + d[5], 0),
        fees30d: fee.reduce((t, f, i) => t + f * at[i].liquidity, 0),
        foldUsd: [foldUsd[0], foldUsd[SAMPLES]],
        quoteUsd: [quoteUsd[0], quoteUsd[SAMPLES]],
        history: { s: at.map(x => x.s), path: paths[p] },
        depth: depth[p].filter(d => d.liquidity > 0),
      };
    });
    return Response.json(pools, {
      headers: { "cache-control": "public, s-maxage=1800, stale-while-revalidate=86400" },
    });
  } catch (e) {
    console.error(e instanceof Error ? e.name : "pools failed");
    return Response.json({ error: "Pool data is unavailable right now." }, { status: 502 });
  }
}
