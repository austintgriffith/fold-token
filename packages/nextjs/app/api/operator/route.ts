import { type Address, getAddress, isAddress } from "viem";
import externalContracts from "~~/contracts/externalContracts";
import { overLimit, tooMany } from "~~/utils/fold/limit";
import { networkClient, readJobIds, readNodes } from "~~/utils/fold/network";
import type { Operator } from "~~/utils/fold/types";

const { BondingRegistry, Interfold, LockVotes, Votes } = externalContracts[1];

/** One wallet's nodes, unclaimed pay and votes. Finds nodes by the wallet that owns the bond or runs the node. */
export async function GET(req: Request) {
  if (overLimit(req, "wallet", 60)) return tooMany();
  const param = new URL(req.url).searchParams.get("address") ?? "";
  if (!isAddress(param, { strict: false })) return Response.json({ error: "Not an address" }, { status: 400 });
  const a: Address = getAddress(param);
  try {
    const c = networkClient();
    const [all, ids, [votes, lockVotes, delegate]] = await Promise.all([
      readNodes(c),
      readJobIds(c),
      c.multicall({
        allowFailure: false,
        contracts: [
          { ...Votes, functionName: "getVotes", args: [a] },
          { ...LockVotes, functionName: "getVotes", args: [a] },
          { ...LockVotes, functionName: "delegates", args: [a] },
        ],
      }),
    ]);
    const mine = all.filter(n => n.owner === a || n.operator === a);
    const [pending, claimable, rewards] = await Promise.all([
      c.multicall({
        allowFailure: false,
        contracts: mine.map(n => ({
          ...BondingRegistry,
          functionName: "pendingExits" as const,
          args: [n.operator] as const,
        })),
      }),
      c.multicall({
        allowFailure: false,
        contracts: mine.map(n => ({
          ...BondingRegistry,
          functionName: "previewClaimable" as const,
          args: [n.operator] as const,
        })),
      }),
      c.multicall({
        allowFailure: false,
        contracts: ids.map(id => ({ ...Interfold, functionName: "pendingReward" as const, args: [id, a] as const })),
      }),
    ]);
    const operator: Operator = {
      nodes: mine
        .map((n, i) => ({
          ...n,
          exitingBond: pending[i][1].toString(),
          claimableTickets: claimable[i][0].toString(),
          claimableBond: claimable[i][1].toString(),
        }))
        .filter(n => n.registered || n.exitingBond !== "0" || n.claimableTickets !== "0" || n.claimableBond !== "0"),
      rewards: ids.flatMap((id, i) =>
        rewards[i] ? [{ id: id.toString(), number: i + 1, amount: rewards[i].toString() }] : [],
      ),
      votes: votes.toString(),
      lockVotes: lockVotes.toString(),
      delegate,
    };
    return Response.json(operator, { headers: { "cache-control": "no-store" } });
  } catch (e) {
    console.error(e instanceof Error ? e.name : "operator failed");
    return Response.json({ error: "Could not load nodes and votes." }, { status: 502 });
  }
}
