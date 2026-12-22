import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { zeroAddress } from "viem";
import { useAccount, usePublicClient } from "wagmi";
import externalContracts from "~~/contracts/externalContracts";
import { useScaffoldWriteContract } from "~~/hooks/scaffold-eth";
import { loud } from "~~/utils/fold/loud";

const { FOLD, LockVotes, SUSDS, TicketToken, VotingEscrow } = externalContracts[1];
const MAX = 2n ** 256n - 1n;

/** Claim node pay, add tickets, take back exited collateral, and lock FOLD for votes. */
export const useNodeActions = () => {
  const { address } = useAccount();
  const publicClient = usePublicClient({ chainId: 1 });
  const queryClient = useQueryClient();
  const interfold = useScaffoldWriteContract({ contractName: "Interfold" });
  const bonding = useScaffoldWriteContract({ contractName: "BondingRegistry" });
  const susds = useScaffoldWriteContract({ contractName: "SUSDS" });
  const foldToken = useScaffoldWriteContract({ contractName: "FOLD" });
  const escrow = useScaffoldWriteContract({ contractName: "VotingEscrow" });
  const lockVotes = useScaffoldWriteContract({ contractName: "LockVotes" });
  const [busy, setBusy] = useState<{ id: string; label: string }>();

  const run = async (id: string, label: string, steps: (say: (label: string) => void) => Promise<void>) => {
    const say = (next: string) => setBusy({ id, label: next });
    say(label);
    try {
      await steps(say);
      return true;
    } catch {
      // useScaffoldWriteContract already showed the reason.
      return false;
    } finally {
      await queryClient.invalidateQueries({ predicate: q => q.queryKey[0] !== "pools" });
      setBusy(undefined);
    }
  };

  const claimPay = (ids: string[]) =>
    run("pay", "Claiming…", async () => {
      await interfold.writeContractAsync({ functionName: "claimRewards", args: [ids.map(BigInt)] });
    });

  const addTickets = (operator: string, cost: bigint) =>
    run(`tickets-${operator}`, "Checking…", async say => {
      if (!address || !publicClient) return;
      const allowed = await loud(
        publicClient.readContract({
          ...SUSDS,
          functionName: "allowance",
          args: [address, TicketToken.address],
        }),
      );
      if (allowed < cost) {
        say("Approving…");
        await susds.writeContractAsync({ functionName: "approve", args: [TicketToken.address, cost] });
      }
      say("Adding…");
      await bonding.writeContractAsync({ functionName: "addTicketBalanceFor", args: [operator, cost] });
    });

  const claimExit = (operator: string) =>
    run(`exit-${operator}`, "Claiming…", async () => {
      await bonding.writeContractAsync({ functionName: "claimExitsFor", args: [operator, MAX, MAX] });
    });

  const countMyVotes = async (say: (label: string) => void) => {
    say("Turning on votes…");
    await lockVotes.writeContractAsync({ functionName: "delegate", args: [address!] });
  };

  /** New locks have no votes until the wallet points them at someone. Point them at the owner. */
  const lockToVote = (amount: bigint) =>
    run("lock", "Checking…", async say => {
      if (!address || !publicClient) return;
      const [allowed, delegate] = await loud(
        Promise.all([
          publicClient.readContract({ ...FOLD, functionName: "allowance", args: [address, VotingEscrow.address] }),
          publicClient.readContract({ ...LockVotes, functionName: "delegates", args: [address] }),
        ]),
      );
      if (allowed < amount) {
        say("Approving…");
        await foldToken.writeContractAsync({ functionName: "approve", args: [VotingEscrow.address, amount] });
      }
      say("Locking…");
      const call = { functionName: "createLock", args: [amount] } as const;
      const gas = await loud(publicClient.estimateContractGas({ ...VotingEscrow, ...call, account: address }));
      await escrow.writeContractAsync({ ...call, gas: (gas * 3n) / 2n });
      if (delegate === zeroAddress) await countMyVotes(say);
    });

  const turnOnVotes = () => run("votes", "Turning on votes…", countMyVotes);

  return { claimPay, addTickets, claimExit, lockToVote, turnOnVotes, busy };
};
