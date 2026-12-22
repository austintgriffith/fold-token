import { type PublicClient, createPublicClient, http, zeroAddress } from "viem";
import { mainnet } from "viem/chains";
import externalContracts from "~~/contracts/externalContracts";
import { serverRpcUrl } from "~~/utils/fold/server";

const { NodeRegistry, BondingRegistry, Interfold } = externalContracts[1];
/** Before any Interfold contract that emits events we read. */
export const FIRST_BLOCK = 25_786_000n;

export const networkClient = () =>
  createPublicClient({
    chain: mainnet,
    transport: http(serverRpcUrl(), { timeout: 20_000, retryCount: 4 }),
  }) as PublicClient;

/** Everyone who ever ran a node, with their state now. */
export const readNodes = async (client: PublicClient) => {
  const added = await client.getContractEvents({
    ...NodeRegistry,
    eventName: "CiphernodeAdded",
    fromBlock: FIRST_BLOCK,
    strict: true,
  });
  const operators = [...new Set(added.map(l => l.args.node))];
  const each = { allowFailure: false, batchSize: 0 } as const;
  const [owners, registered, active, tickets] = await Promise.all([
    client.multicall({
      ...each,
      contracts: operators.map(o => ({ ...BondingRegistry, functionName: "bondOwnerOf" as const, args: [o] as const })),
    }),
    client.multicall({
      ...each,
      contracts: operators.map(o => ({
        ...BondingRegistry,
        functionName: "isRegistered" as const,
        args: [o] as const,
      })),
    }),
    client.multicall({
      ...each,
      contracts: operators.map(o => ({ ...BondingRegistry, functionName: "isActive" as const, args: [o] as const })),
    }),
    client.multicall({
      ...each,
      contracts: operators.map(o => ({
        ...BondingRegistry,
        functionName: "availableTickets" as const,
        args: [o] as const,
      })),
    }),
  ]);
  return operators.map((operator, i) => ({
    operator,
    owner: owners[i] === zeroAddress ? operator : owners[i],
    registered: registered[i],
    active: active[i],
    tickets: Number(tickets[i]),
  }));
};

/** Job ids are the contract address followed by a counter from 0. */
export const readJobIds = async (client: PublicClient) => {
  const next = await client.readContract({ ...Interfold, functionName: "nexte3Id" });
  const count = Number(next & ((1n << 96n) - 1n));
  const base = next - BigInt(count);
  return Array.from({ length: count }, (_, i) => base + BigInt(i));
};
