import { type Address, createPublicClient, getAddress, http, isAddress, pad, parseAbiItem, toHex } from "viem";
import { mainnet } from "viem/chains";
import externalContracts from "~~/contracts/externalContracts";
import { overLimit, tooMany } from "~~/utils/fold/limit";
import { POOLS } from "~~/utils/fold/liquidity";
import { serverRpcUrl } from "~~/utils/fold/server";
import type { LpPosition, PoolName } from "~~/utils/fold/types";

const { PositionManager, StateView } = externalContracts[1];
const FIRST_POOL_BLOCK = 25_490_000n; // Before the first FOLD pool, July 10 2026.
const mask = (1n << 256n) - 1n;

/** Every FOLD/ETH and FOLD/USDC position this wallet holds in the two big pools. */
export async function GET(req: Request) {
  if (overLimit(req, "wallet", 60)) return tooMany();
  const param = new URL(req.url).searchParams.get("address") ?? "";
  if (!isAddress(param, { strict: false })) return Response.json({ error: "Not an address" }, { status: 400 });
  const owner: Address = getAddress(param);
  try {
    const c = createPublicClient({ chain: mainnet, transport: http(serverRpcUrl(), { timeout: 20_000 }) });
    const received = await c.getLogs({
      address: PositionManager.address,
      event: parseAbiItem("event Transfer(address indexed from, address indexed to, uint256 indexed id)"),
      args: { to: owner },
      fromBlock: FIRST_POOL_BLOCK,
    });
    const ids = [...new Set(received.map(l => l.args.id!))];
    const [owners, infos] = await Promise.all([
      // Fails for burned positions.
      c.multicall({
        contracts: ids.map(id => ({ ...PositionManager, functionName: "ownerOf" as const, args: [id] as const })),
      }),
      c.multicall({
        allowFailure: false,
        contracts: ids.map(id => ({
          ...PositionManager,
          functionName: "getPoolAndPositionInfo" as const,
          args: [id] as const,
        })),
      }),
    ]);
    const mine = ids.flatMap((id, i) => {
      const [key, info] = infos[i];
      const pool = (Object.keys(POOLS) as PoolName[]).find(n => {
        const k = POOLS[n].key;
        return (
          k.currency0.toLowerCase() === key.currency0.toLowerCase() &&
          k.currency1.toLowerCase() === key.currency1.toLowerCase() &&
          k.fee === key.fee &&
          k.tickSpacing === key.tickSpacing &&
          k.hooks === key.hooks
        );
      });
      if (!pool || owners[i].result !== owner) return [];
      // Packed as: pool id (200 bits), upper tick (24), lower tick (24), subscriber flag (8).
      const tickLower = Number(BigInt.asIntN(24, info >> 8n));
      const tickUpper = Number(BigInt.asIntN(24, info >> 32n));
      return [{ id, pool, tickLower, tickUpper }];
    });
    const [states, growths, prices] = await Promise.all([
      c.multicall({
        allowFailure: false,
        contracts: mine.map(m => ({
          ...StateView,
          functionName: "getPositionInfo" as const,
          args: [
            POOLS[m.pool].id,
            PositionManager.address,
            m.tickLower,
            m.tickUpper,
            pad(toHex(m.id), { size: 32 }),
          ] as const,
        })),
      }),
      c.multicall({
        allowFailure: false,
        contracts: mine.map(m => ({
          ...StateView,
          functionName: "getFeeGrowthInside" as const,
          args: [POOLS[m.pool].id, m.tickLower, m.tickUpper] as const,
        })),
      }),
      c.multicall({
        allowFailure: false,
        contracts: mine.map(m => ({
          ...StateView,
          functionName: "getSlot0" as const,
          args: [POOLS[m.pool].id] as const,
        })),
      }),
    ]);
    const positions: LpPosition[] = mine
      .map((m, i) => {
        const [liquidity, last0, last1] = states[i];
        const owed = (now: bigint, last: bigint) => ((((now - last) & mask) * liquidity) >> 128n).toString();
        return {
          id: m.id.toString(),
          pool: m.pool,
          tickLower: m.tickLower,
          tickUpper: m.tickUpper,
          liquidity: liquidity.toString(),
          sqrtPriceX96: prices[i][0].toString(),
          feeQuote: owed(growths[i][0], last0),
          feeFold: owed(growths[i][1], last1),
        };
      })
      .filter(p => p.liquidity !== "0");
    return Response.json(positions, { headers: { "cache-control": "no-store" } });
  } catch (e) {
    console.error(e instanceof Error ? e.name : "liquidity failed");
    return Response.json({ error: "Could not load liquidity positions." }, { status: 502 });
  }
}
