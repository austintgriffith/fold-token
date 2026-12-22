import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useAccount, usePublicClient } from "wagmi";
import externalContracts from "~~/contracts/externalContracts";
import { useScaffoldWriteContract } from "~~/hooks/scaffold-eth";
import { loud } from "~~/utils/fold/loud";
import type { VoteLock } from "~~/utils/fold/types";

const { VotingEscrow, LockNFT } = externalContracts[1];

export const useVoteLocks = () => {
  const { address } = useAccount();
  const publicClient = usePublicClient({ chainId: 1 });
  const queryClient = useQueryClient();
  const nft = useScaffoldWriteContract({ contractName: "LockNFT" });
  const escrow = useScaffoldWriteContract({ contractName: "VotingEscrow" });
  const [busy, setBusy] = useState<string>();

  const run = async (steps: () => Promise<void>) => {
    try {
      await steps();
    } catch {
      // useScaffoldWriteContract already showed the reason.
    } finally {
      await queryClient.invalidateQueries();
      setBusy(undefined);
    }
  };

  /** Starts the exit for each lock, one transaction per lock, after a one-time approval. */
  const unlock = (locks: VoteLock[]) =>
    run(async () => {
      if (!address || !publicClient) return;
      setBusy("Checking…");
      const approved = await loud(
        publicClient.readContract({
          ...LockNFT,
          functionName: "isApprovedForAll",
          args: [address, VotingEscrow.address],
        }),
      );
      if (!approved) {
        setBusy("Approving…");
        await nft.writeContractAsync({ functionName: "setApprovalForAll", args: [VotingEscrow.address, true] });
      }
      for (const [i, lock] of locks.entries()) {
        setBusy(locks.length > 1 ? `Unlocking ${i + 1} of ${locks.length}…` : "Unlocking…");
        const functionName = lock.voting ? "resetVotesAndBeginWithdrawal" : "beginWithdrawal";
        const args = [BigInt(lock.id)] as const;
        // This call costs more or less gas depending on the block it lands in. Plain wallet estimates ran out of gas
        // in fork tests, so allow 50% extra. Unused gas is not charged.
        const gas = await loud(
          publicClient.estimateContractGas({ ...VotingEscrow, functionName, args, account: address }),
        );
        await escrow.writeContractAsync({ functionName, args, gas: (gas * 3n) / 2n });
      }
    });

  const claim = (id: string) =>
    run(async () => {
      setBusy(`claim-${id}`);
      await escrow.writeContractAsync({ functionName: "withdraw", args: [BigInt(id)] });
    });

  /** Puts an exiting lock back. Its votes return, and a later unlock starts a fresh wait. */
  const relock = (id: string) =>
    run(async () => {
      if (!address || !publicClient) return;
      setBusy(`relock-${id}`);
      const call = { functionName: "cancelWithdrawalRequest", args: [BigInt(id)] } as const;
      const gas = await loud(publicClient.estimateContractGas({ ...VotingEscrow, ...call, account: address }));
      await escrow.writeContractAsync({ ...call, gas: (gas * 3n) / 2n });
    });

  return { unlock, claim, relock, busy };
};
