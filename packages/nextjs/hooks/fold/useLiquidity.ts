import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { type Hex, encodeFunctionData, parseEther } from "viem";
import { useAccount, usePublicClient, useSignTypedData } from "wagmi";
import externalContracts from "~~/contracts/externalContracts";
import { useScaffoldReadContract, useScaffoldWriteContract } from "~~/hooks/scaffold-eth";
import {
  DOWN,
  POOLS,
  type Plan,
  UP,
  amountsAt,
  encodeCollect,
  encodeMint,
  encodeRemove,
  tickToS,
  x96ToS,
} from "~~/utils/fold/liquidity";
import { loud } from "~~/utils/fold/loud";
import { PERMIT2, permitTypedData } from "~~/utils/fold/swap";
import type { LpPosition } from "~~/utils/fold/types";

const { FOLD, Permit2, PositionManager, StateView } = externalContracts[1];
export const useLiquidity = () => {
  const { address } = useAccount();
  const publicClient = usePublicClient({ chainId: 1 });
  const queryClient = useQueryClient();
  const { signTypedDataAsync } = useSignTypedData();
  const manager = useScaffoldWriteContract({ contractName: "PositionManager" });
  const foldToken = useScaffoldWriteContract({ contractName: "FOLD" });
  const [busy, setBusy] = useState<string>();
  const allowance = useScaffoldReadContract({
    contractName: "FOLD",
    functionName: "allowance",
    args: [address, PERMIT2],
    query: { enabled: !!address },
  });

  const run = async (label: string, steps: () => Promise<void>) => {
    setBusy(label);
    try {
      await steps();
      return true;
    } catch {
      // useScaffoldWriteContract already showed the reason.
      return false;
    } finally {
      await queryClient.invalidateQueries({ predicate: q => q.queryKey[0] !== "pools" });
      setBusy(undefined);
    }
  };

  const deadline = async () => (await loud(publicClient!.getBlock())).timestamp + 1200n;
  const price = async (pool: keyof typeof POOLS) =>
    x96ToS(
      (await loud(publicClient!.readContract({ ...StateView, functionName: "getSlot0", args: [POOLS[pool].id] })))[0],
    );

  /** A little extra, so a small price move does not ask for a second approval. Permit2 still needs a signature to spend. */
  const approve = (amount: bigint) =>
    run("Approving…", async () => {
      await foldToken.writeContractAsync({ functionName: "approve", args: [PERMIT2, (amount * 5n) / 4n] });
      await allowance.refetch();
    });

  /** Sends exactly the plan on screen. If the price has left its limits, the transaction fails. */
  const add = (plan: Plan) =>
    run("Adding…", async () => {
      if (!address || !publicClient) return;
      const [until, [, , nonce]] = await Promise.all([
        deadline(),
        loud(
          publicClient.readContract({
            ...Permit2,
            functionName: "allowance",
            args: [address, FOLD.address, PositionManager.address],
          }),
        ),
      ]);
      const calls: Hex[] = [
        encodeFunctionData({
          abi: PositionManager.abi,
          functionName: "modifyLiquidities",
          args: [encodeMint(plan.ticks, plan.liquidity, plan.ethMax, plan.foldMax, address), until],
        }),
      ];
      if (plan.foldMax) {
        const permit = permitTypedData(plan.foldMax, nonce, until, PositionManager.address);
        setBusy("Sign in your wallet…");
        const signature = await loud(signTypedDataAsync(permit));
        setBusy("Adding…");
        calls.unshift(
          encodeFunctionData({
            abi: PositionManager.abi,
            functionName: "permit",
            args: [address, permit.message, signature],
          }),
        );
      }
      await manager.writeContractAsync({ functionName: "multicall", args: [calls], value: plan.ethMax });
    });

  const collect = (p: LpPosition) =>
    run(`collect-${p.id}`, async () => {
      if (!address) return;
      await manager.writeContractAsync({
        functionName: "modifyLiquidities",
        args: [encodeCollect(p.pool, BigInt(p.id), address), await deadline()],
      });
    });

  const remove = (p: LpPosition) =>
    run(`remove-${p.id}`, async () => {
      if (!address) return;
      const s = await price(p.pool);
      const [lower, upper] = [tickToS(p.tickLower), tickToS(p.tickUpper)];
      const least = (n: number) => BigInt(Math.floor(n * (1 - 1e-9)));
      await manager.writeContractAsync({
        functionName: "modifyLiquidities",
        args: [
          encodeRemove(
            p.pool,
            BigInt(p.id),
            least(amountsAt(Number(p.liquidity), s * UP, lower, upper)[0]),
            least(amountsAt(Number(p.liquidity), s * DOWN, lower, upper)[1]),
            address,
          ),
          await deadline(),
        ],
      });
    });

  return { approve, add, collect, remove, busy, approved: allowance.data as unknown as bigint | undefined };
};

export const ETH_GAS_RESERVE = parseEther("0.003");
