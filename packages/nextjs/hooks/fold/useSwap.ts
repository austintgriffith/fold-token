import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useAccount, usePublicClient, useSignTypedData } from "wagmi";
import externalContracts from "~~/contracts/externalContracts";
import { useScaffoldReadContract, useScaffoldWriteContract } from "~~/hooks/scaffold-eth";
import {
  COMMAND_PERMIT_AND_SWAP,
  COMMAND_SWAP,
  PERMIT2,
  POOL_KEY,
  ROUTER,
  encodePermit,
  encodeSwap,
  permitTypedData,
} from "~~/utils/fold/swap";
import { getParsedError, notification } from "~~/utils/scaffold-eth";

const { FOLD, Permit2 } = externalContracts[1];

export const useSwap = (buy: boolean, amountIn: bigint) => {
  const { address } = useAccount();
  const publicClient = usePublicClient({ chainId: 1 });
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState<string>();
  const { signTypedDataAsync } = useSignTypedData();
  const router = useScaffoldWriteContract({ contractName: "UniversalRouter" });
  const fold = useScaffoldWriteContract({ contractName: "FOLD" });

  const quoteArgs = (exactAmount: bigint) =>
    [{ poolKey: POOL_KEY, zeroForOne: buy, exactAmount, hookData: "0x" }] as const;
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
    contractName: "FOLD",
    functionName: "allowance",
    args: [address, PERMIT2],
    query: { enabled: !!address && !buy },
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
      await fold.writeContractAsync({ functionName: "approve", args: [PERMIT2, amountIn] });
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
      const deadline = (await publicClient.getBlock()).timestamp + 1200n;
      let commands: `0x${string}` = COMMAND_SWAP;
      const inputs = [encodeSwap(buy, amountIn, minOut)];
      if (!buy) {
        const [, , nonce] = await publicClient.readContract({
          ...Permit2,
          functionName: "allowance",
          args: [address, FOLD.address, ROUTER],
        });
        const permit = permitTypedData(amountIn, nonce, deadline);
        setBusy("Sign in your wallet…");
        const signature = await signTypedDataAsync(permit).catch(e => {
          notification.error(getParsedError(e));
          throw e;
        });
        inputs.unshift(encodePermit(permit.message, signature));
        commands = COMMAND_PERMIT_AND_SWAP;
        setBusy("Selling…");
      }
      await router.writeContractAsync({
        functionName: "execute",
        args: [commands, inputs, deadline],
        value: buy ? amountIn : 0n,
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
    needsApproval: !buy && amountIn > 0n && approved !== undefined && approved < amountIn,
    allowanceLoading: !buy && !!address && approved === undefined,
    busy,
    approve,
    swap,
  };
};
