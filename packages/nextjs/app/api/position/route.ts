import { type Address, createPublicClient, formatEther, getAddress, http, isAddress } from "viem";
import { mainnet } from "viem/chains";
import externalContracts from "~~/contracts/externalContracts";
import { overLimit, tooMany } from "~~/utils/fold/limit";
import { serverRpcUrl } from "~~/utils/fold/server";
import type { Position } from "~~/utils/fold/types";

const { FOLD, BondingRegistry, VotingEscrow, ExitQueue } = externalContracts[1];

export async function GET(req: Request) {
  if (overLimit(req, "wallet", 60)) return tooMany();
  const param = new URL(req.url).searchParams.get("address") ?? "";
  if (!isAddress(param, { strict: false })) return Response.json({ error: "Not an address" }, { status: 400 });
  const a: Address = getAddress(param);
  try {
    const client = createPublicClient({ chain: mainnet, transport: http(serverRpcUrl(), { timeout: 12_000 }) });
    const opts = { allowFailure: false, batchSize: 0 } as const;
    const [balance, sellable, lockCount, tge, bonded, owned, lastId, cooldown] = await client.multicall({
      ...opts,
      contracts: [
        { ...FOLD, functionName: "balanceOf", args: [a] },
        { ...FOLD, functionName: "transferableBalanceOf", args: [a] },
        { ...FOLD, functionName: "lockCount", args: [a] },
        { ...FOLD, functionName: "tgeTimestamp" },
        { ...BondingRegistry, functionName: "totalBonded", args: [a] },
        { ...VotingEscrow, functionName: "ownedTokens", args: [a] },
        { ...VotingEscrow, functionName: "lastLockId" },
        { ...ExitQueue, functionName: "cooldown" },
      ],
    });
    // A lock's NFT moves to the escrow during an exit, so the queue is the only record of who is exiting.
    const ids = Array.from({ length: Number(lastId) }, (_, i) => BigInt(i + 1));
    const [queue, locks] = await Promise.all([
      client.multicall({
        ...opts,
        contracts: ids.map(id => ({ ...ExitQueue, functionName: "queue" as const, args: [id] as const })),
      }),
      client.multicall({
        ...opts,
        contracts: Array.from({ length: Number(lockCount) }, (_, i) => ({
          ...FOLD,
          functionName: "locks" as const,
          args: [a, BigInt(i)] as const,
        })),
      }),
    ]);
    const exiting = ids.flatMap((id, i) => (queue[i].holder === a ? [{ id, queuedAt: queue[i].queuedAt }] : []));
    const [exitAmounts, canExit, ownedAmounts, voting, policies] = await Promise.all([
      client.multicall({
        ...opts,
        contracts: exiting.map(e => ({ ...VotingEscrow, functionName: "locked" as const, args: [e.id] as const })),
      }),
      client.multicall({
        ...opts,
        contracts: exiting.map(e => ({ ...ExitQueue, functionName: "canExit" as const, args: [e.id] as const })),
      }),
      client.multicall({
        ...opts,
        contracts: owned.map(id => ({ ...VotingEscrow, functionName: "locked" as const, args: [id] as const })),
      }),
      client.multicall({
        ...opts,
        contracts: owned.map(id => ({ ...VotingEscrow, functionName: "isVoting" as const, args: [id] as const })),
      }),
      client.multicall({
        ...opts,
        contracts: locks.map(l => ({
          ...FOLD,
          functionName: "lockPolicyOf" as const,
          args: [l[0] as `0x${string}`] as const,
        })),
      }),
    ]);

    const now = Date.now() / 1000;
    let unlocksPerDay = 0;
    let unlockedBy = 0;
    policies.forEach(({ holdUntil, unlock }, i) => {
      const start = Number(unlock.anchor === 1 ? tge : unlock.start);
      const cliff = start + Number(unlock.cliffDuration);
      const vest = Number(unlock.vestDuration);
      const end = Math.max(vest ? start + vest : cliff, Number(holdUntil));
      if (end <= now) return;
      unlockedBy = Math.max(unlockedBy, end);
      if (vest && now >= cliff && now >= Number(holdUntil))
        unlocksPerDay += (Number(formatEther(locks[i][1])) / vest) * 86400;
    });

    const position: Position = {
      address: a,
      sellable: sellable.toString(),
      walletLocked: (balance - sellable).toString(),
      unlocksPerDay,
      unlockedBy,
      bonded: bonded.toString(),
      cooldownDays: Number(cooldown) / 86400,
      voteLocks: owned
        .map((id, i) => ({ id: id.toString(), amount: ownedAmounts[i].amount.toString(), voting: voting[i] }))
        .filter(l => l.amount !== "0"),
      exits: exiting
        .map((e, i) => ({
          id: e.id.toString(),
          amount: exitAmounts[i].amount.toString(),
          readyAt: Number(e.queuedAt + cooldown),
          ready: canExit[i],
        }))
        .filter(e => e.amount !== "0")
        .sort((x, y) => x.readyAt - y.readyAt),
    };
    return Response.json(position, { headers: { "cache-control": "no-store" } });
  } catch (e) {
    console.error(e instanceof Error ? e.name : e);
    return Response.json({ error: "Could not read Ethereum just now." }, { status: 502 });
  }
}
