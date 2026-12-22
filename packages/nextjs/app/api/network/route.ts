import { formatEther, hexToString } from "viem";
import externalContracts from "~~/contracts/externalContracts";
import { overLimit, refuseQuery, tooMany } from "~~/utils/fold/limit";
import { metadataUrl, phaseOf } from "~~/utils/fold/metadata";
import { FIRST_BLOCK, networkClient, readJobIds, readNodes } from "~~/utils/fold/network";
import type { Job, Network, Proposal } from "~~/utils/fold/types";

export const maxDuration = 60;

const { BondingRegistry, FOLD, Interfold, NodeRegistry, Proposals, SecretBallot, SUSDS, VotingEscrow } =
  externalContracts[1];
type Client = ReturnType<typeof networkClient>;

const readJobs = async (c: Client): Promise<Job[]> => {
  const [ids, stages, pay] = await Promise.all([
    readJobIds(c),
    c.getContractEvents({ ...Interfold, eventName: "E3StageChanged", fromBlock: FIRST_BLOCK, strict: true }),
    c.getContractEvents({ ...Interfold, eventName: "RewardCredited", fromBlock: FIRST_BLOCK, strict: true }),
  ]);
  return Promise.all(
    ids.map(async (id, i) => {
      const steps = stages.filter(l => l.args.e3Id === id);
      const [block, nodes] = await Promise.all([
        c.getBlock({ blockNumber: steps[0].blockNumber }),
        // Reverts when no group was ever picked.
        c.readContract({ ...NodeRegistry, functionName: "getCommitteeNodes", args: [id] }).catch(() => []),
      ]);
      return {
        number: i + 1,
        startedAt: Number(block.timestamp),
        stage: steps[steps.length - 1].args.newStage,
        nodes: [...nodes],
        pay: Number(formatEther(pay.find(l => l.args.e3Id === id)?.args.amount ?? 0n)),
      };
    }),
  );
};

const readMetadata = async (uri: string) => {
  try {
    const url = metadataUrl(uri);
    if (!url) throw new Error("Not an IPFS link");
    const res = await fetch(url, {
      redirect: "error",
      next: { revalidate: 604_800 },
      signal: AbortSignal.timeout(8_000),
    });
    const { title, summary } = await res.json();
    return { title: String(title).slice(0, 200), summary: String(summary ?? "").slice(0, 500) };
  } catch {
    return { title: "Proposal", summary: "" };
  }
};

const readProposals = async (c: Client): Promise<Proposal[]> => {
  const created = await c.getContractEvents({
    ...Proposals,
    eventName: "ProposalCreated",
    fromBlock: FIRST_BLOCK,
    strict: true,
  });
  const all = await Promise.all(
    created.map(async ({ args }) => {
      const id = args.proposalId;
      const [state, ballotId, text] = await Promise.all([
        c.readContract({ ...Proposals, functionName: "state", args: [id] }),
        c.readContract({ ...Proposals, functionName: "getBodyProposalId", args: [id, 0, SecretBallot.address] }),
        readMetadata(hexToString(args.metadata)),
      ]);
      const ballot = ballotId
        ? await c.readContract({ ...SecretBallot, functionName: "getProposal", args: [ballotId] })
        : undefined;
      const endsAt = Number(ballot?.parameters.endDate ?? args.endDate);
      const startsAt = Number(ballot?.parameters.startDate ?? args.startDate);
      return {
        id: id.toString(),
        ...text,
        state,
        startsAt,
        endsAt,
        phase: phaseOf(state, startsAt, endsAt, Date.now() / 1000),
        tally: ballot?.tally.counts.map(Number) ?? [],
        snapshot: Number(ballot?.parameters.snapshotBlock ?? 0n),
      };
    }),
  );
  return all.reverse();
};

export async function GET(req: Request) {
  const refused = refuseQuery(req);
  if (refused) return refused;
  if (overLimit(req, "shared", 30)) return tooMany();
  try {
    const c = networkClient();
    const [nodes, jobs, proposals, [bonded, voteLocked, requiredBond, ticketPrice]] = await Promise.all([
      readNodes(c),
      readJobs(c),
      readProposals(c),
      c.multicall({
        allowFailure: false,
        contracts: [
          { ...FOLD, functionName: "balanceOf", args: [BondingRegistry.address] },
          { ...VotingEscrow, functionName: "totalLocked" },
          { ...BondingRegistry, functionName: "requiredCiphernodeBond" },
          { ...BondingRegistry, functionName: "ticketPrice" },
        ],
      }),
    ]);
    const ticketUsd = await c.readContract({ ...SUSDS, functionName: "convertToAssets", args: [ticketPrice] });
    const network: Network = {
      nodes: nodes
        .filter(n => n.registered)
        .map(({ operator, owner, active, tickets }) => ({ operator, owner, active, tickets }))
        .sort((a, b) => Number(b.active) - Number(a.active) || b.tickets - a.tickets || (a.owner < b.owner ? -1 : 1)),
      jobs: jobs.reverse(),
      proposals,
      bonded: bonded.toString(),
      voteLocked: voteLocked.toString(),
      requiredBond: requiredBond.toString(),
      ticketUsd: Number(formatEther(ticketUsd)),
    };
    return Response.json(network, {
      headers: { "cache-control": "public, s-maxage=120, stale-while-revalidate=86400" },
    });
  } catch (e) {
    console.error(e instanceof Error ? e.name : "network failed");
    return Response.json({ error: "Network data is unavailable right now." }, { status: 502 });
  }
}
