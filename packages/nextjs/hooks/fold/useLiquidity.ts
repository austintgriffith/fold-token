import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { type Hex, encodeFunctionData, parseEther } from "viem";
import { useAccount, usePublicClient, useSignTypedData } from "wagmi";
import externalContracts from "~~/contracts/externalContracts";
import { useScaffoldReadContract, useScaffoldWriteContract } from "~~/hooks/scaffold-eth";
import {
  type Moves,
  POOLS,
  amountsAt,
  encodeCollect,
  encodeMint,
  encodeRemove,
  tickToS,
  ticksFor,
  x96ToS,
} from "~~/utils/fold/liquidity";
import { PERMIT2, permitTypedData } from "~~/utils/fold/swap";
import type { LpPosition } from "~~/utils/fold/types";
import { getParsedError, notification } from "~~/utils/scaffold-eth";

const { FOLD, Permit2, PositionManager, StateView } = externalContracts[1];
// The price may move this much while the transaction waits. Past that it fails and nothing is spent.
const DRIFT = 0.01;
const up = 1 + DRIFT / 2; // on s, the square root of the price
const down = 1 - DRIFT / 2;

export type Target = { token: "FOLD" | "ETH"; amount: bigint };

/** The FOLD/ETH position that uses `target` at today's price, and the most it may cost if the price drifts. */
export const planAdd = (target: Target, foldBalance: bigint, s: number, moves: Moves) => {
  const ticks = ticksFor(s, moves);
  const [lower, upper] = [tickToS(ticks.lower), tickToS(ticks.upper)];
  const [ethPer, foldPer] = amountsAt(1, s, lower, upper);
  // A hair under, so rounding never asks for more than was typed.
  const liquidity = (Number(target.amount) / (target.token === "FOLD" ? foldPer : ethPer)) * (1 - 1e-9);
  const big = (n: number) => BigInt(Math.ceil(n));
  const fold = big(foldPer * liquidity);
  const foldMax = fold && big(amountsAt(liquidity, s * up, lower, upper)[1] * (1 + 1e-9));
  return {
    ticks,
    liquidity: BigInt(Math.floor(liquidity)),
    fold,
    ethMax: big(amountsAt(liquidity, s * down, lower, upper)[0] * (1 + 1e-9)),
    foldMax: foldMax > foldBalance && fold <= foldBalance ? foldBalance : foldMax,
  };
};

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

  const deadline = async () => (await publicClient!.getBlock()).timestamp + 1200n;
  const price = async (pool: keyof typeof POOLS) =>
    x96ToS((await publicClient!.readContract({ ...StateView, functionName: "getSlot0", args: [POOLS[pool].id] }))[0]);

  /** A little extra, so a small price move does not ask for a second approval. Permit2 still needs a signature to spend. */
  const approve = (amount: bigint) =>
    run("Approving…", async () => {
      await foldToken.writeContractAsync({ functionName: "approve", args: [PERMIT2, (amount * 5n) / 4n] });
      await allowance.refetch();
    });

  const add = (target: Target, foldBalance: bigint, moves: Moves) =>
    run("Adding…", async () => {
      if (!address || !publicClient) return;
      const [until, s, [, , nonce]] = await Promise.all([
        deadline(),
        price("ETH"),
        publicClient.readContract({
          ...Permit2,
          functionName: "allowance",
          args: [address, FOLD.address, PositionManager.address],
        }),
      ]);
      const plan = planAdd(target, foldBalance, s, moves);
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
        const signature = await signTypedDataAsync(permit).catch(e => {
          notification.error(getParsedError(e));
          throw e;
        });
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
            least(amountsAt(Number(p.liquidity), s * up, lower, upper)[0]),
            least(amountsAt(Number(p.liquidity), s * down, lower, upper)[1]),
            address,
          ),
          await deadline(),
        ],
      });
    });

  return { approve, add, collect, remove, busy, approved: allowance.data as unknown as bigint | undefined };
};

export const ETH_GAS_RESERVE = parseEther("0.003");
