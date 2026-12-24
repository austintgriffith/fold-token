import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useAccount, usePublicClient, useSignTypedData } from "wagmi";
import externalContracts from "~~/contracts/externalContracts";
import { useScaffoldReadContract, useScaffoldWriteContract } from "~~/hooks/scaffold-eth";
import { loud } from "~~/utils/fold/loud";
import {
  COMMAND_PERMIT_AND_SWAP,
  COMMAND_SWAP,
  PERMIT2,
  POOL_KEYS,
  ROUTER,
  encodePermit,
  encodeSwap,
  permitTypedData,
} from "~~/utils/fold/swap";
import type { PoolName } from "~~/utils/fold/types";

const { FOLD, Permit2, USDC } = externalContracts[1];

export const useSwap = (coin: PoolName, buy: boolean, amountIn: bigint) => {
  const { address } = useAccount();
  const publicClient = usePublicClient({ chainId: 1 });
  const queryClient = useQueryClient();
  // ETH needs no approval or permit.
  const spends = !buy ? "FOLD" : coin === "USDC" ? "USDC" : undefined;
  const [busy, setBusy] = useState<string>();
  const { signTypedDataAsync } = useSignTypedData();
  const router = useScaffoldWriteContract({ contractName: "UniversalRouter" });
  const token = useScaffoldWriteContract({ contractName: spends ?? "FOLD" });

  const quoteArgs = (exactAmount: bigint) =>
    [{ poolKey: POOL_KEYS[coin], zeroForOne: buy, exactAmount, hookData: "0x" }] as const;
  const quote = useScaffoldReadContract({
    contractName: "V4Quoter",
    functionName: "quoteExactInputSingle",
    args: quoteArgs(amountIn),
    query: { enabled: amountIn > 0n, retry: 1 },
  });
  // The same swap at 1/1000 the size gives the price before our own trade moves it.
  const probeIn = amountIn / 1000n;
  const probe = useScaffoldReadContract({
    contractName: "V4Quoter",
    functionName: "quoteExactInputSingle",
    args: quoteArgs(probeIn),
    query: { enabled: probeIn > 0n, retry: 1 },
  });
  const allowance = useScaffoldReadContract({
    contractName: spends ?? "FOLD",
    functionName: "allowance",
    args: [address, PERMIT2],
    query: { enabled: !!address && !!spends },
  });

  const approved = allowance.data as unknown as bigint | undefined;

  const amountOut = amountIn > 0n ? quote.data?.[0] : undefined;
  const probeOut = probe.data?.[0];
  const impact =
    amountOut && probeOut
      ? Math.max(0, 1 - Number(amountOut) / Number(amountIn) / (Number(probeOut) / Number(probeIn)))
      : 0;

  const refresh = () => queryClient.invalidateQueries();

  const approve = async () => {
    setBusy("Approving…");
    try {
      await token.writeContractAsync({ functionName: "approve", args: [PERMIT2, amountIn] });
      await allowance.refetch();
    } catch {
      // useScaffoldWriteContract already showed the reason.
    } finally {
      setBusy(undefined);
    }
  };

  /** Resolves true once the swap is confirmed and balances are re-read. */
  const swap = async (slippagePct: number) => {
    if (!address || !publicClient || !amountOut) return false;
    try {
      setBusy(buy ? "Buying…" : "Selling…");
      const minOut = (amountOut * BigInt(Math.round((100 - slippagePct) * 100))) / 10_000n;
      const deadline = (await loud(publicClient.getBlock())).timestamp + 1200n;
      let commands: `0x${string}` = COMMAND_SWAP;
      const inputs = [encodeSwap(coin, buy, amountIn, minOut)];
      if (spends) {
        const spent = spends === "USDC" ? USDC.address : FOLD.address;
        const [, , nonce] = await loud(
          publicClient.readContract({
            ...Permit2,
            functionName: "allowance",
            args: [address, spent, ROUTER],
          }),
        );
        const permit = permitTypedData(amountIn, nonce, deadline, ROUTER, spent);
        setBusy("Sign in your wallet…");
        const signature = await loud(signTypedDataAsync(permit));
        inputs.unshift(encodePermit(permit.message, signature));
        commands = COMMAND_PERMIT_AND_SWAP;
        setBusy(buy ? "Buying…" : "Selling…");
      }
      await router.writeContractAsync({
        functionName: "execute",
        args: [commands, inputs, deadline],
        value: spends ? 0n : amountIn,
      });
      await refresh();
      return true;
    } catch {
      return false;
    } finally {
      setBusy(undefined);
    }
  };

  return {
    amountOut,
    impact,
    quoteFailed: amountIn > 0n && quote.isError,
    needsApproval: !!spends && amountIn > 0n && approved !== undefined && approved < amountIn,
    allowanceLoading: !!spends && !!address && approved === undefined,
    busy,
    approve,
    swap,
  };
};
