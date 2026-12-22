"use client";

import { useState } from "react";
import { ActionButton } from "./ActionButton";
import { formatEther, parseEther, zeroAddress } from "viem";
import { useNetwork, useOperator, usePosition } from "~~/hooks/fold/useFold";
import { useNodeActions } from "~~/hooks/fold/useNodeActions";
import { useViewed } from "~~/hooks/fold/useViewed";
import { useScaffoldReadContract } from "~~/hooks/scaffold-eth";
import { day, fold, shortAddress } from "~~/utils/fold/format";
import type { Proposal } from "~~/utils/fold/types";

const link = (id: string) => `https://governance.theinterfold.com/plugins/proposals/#/proposals/private/${id}`;

const ProposalRow = ({ p }: { p: Proposal }) => {
  const open = p.phase === "open";
  const status = open
    ? `Open until ${day(p.endsAt)}`
    : p.phase === "soon"
      ? `Opens ${day(p.startsAt)}`
      : ({ 0: "Being counted", 1: "Canceled", 2: "Passed", 3: "Passed", 4: "Expired" }[p.state] ?? "Closed");
  const [yes = 0, no = 0] = p.tally;
  const total = p.tally.reduce((a, b) => a + b, 0);
  const share = total ? (yes / total) * 100 : 0;
  return (
    <li className="py-4">
      <div className="flex items-start justify-between gap-4">
        <a className="font-semibold hover:underline" href={link(p.id)} target="_blank" rel="noreferrer">
          {p.title}
        </a>
        <span className={`shrink-0 text-sm ${open ? "text-up" : "text-muted"}`}>{status}</span>
      </div>
      {p.summary && <p className="mb-0 mt-1 line-clamp-2 text-sm text-muted">{p.summary}</p>}
      {open ? (
        <a className="btn btn-primary btn-sm mt-3" href={link(p.id)} target="_blank" rel="noreferrer">
          Vote
        </a>
      ) : (
        total > 0 && (
          <div className="mt-3 flex items-center gap-3 text-sm tabular-nums">
            <div className="flex h-2 grow gap-0.5 overflow-hidden rounded-full bg-base-300" aria-hidden="true">
              <div className="bg-up" style={{ width: `${share}%` }} />
              <div className="bg-down" style={{ width: `${(no / total) * 100}%` }} />
            </div>
            {share.toFixed(share > 99 && share < 100 ? 1 : 0)}% yes
          </div>
        )
      )}
    </li>
  );
};

export const VoteSection = () => {
  const { data: network } = useNetwork();
  const { viewed, isMine } = useViewed();
  const { data: operator, isError } = useOperator(viewed);
  const { data: position } = usePosition(viewed);
  const { lockToVote, turnOnVotes, busy } = useNodeActions();
  const [input, setInput] = useState("");
  const { data } = useScaffoldReadContract({
    contractName: "FOLD",
    functionName: "transferableBalanceOf",
    args: [viewed],
    query: { enabled: isMine },
  });
  const free = data as bigint | undefined;
  const amount = input && input !== "." ? parseEther(input) : 0n;
  const other = operator ? BigInt(operator.votes) - BigInt(operator.lockVotes) : 0n;
  const hasLocks = !!position?.voteLocks.length;

  return (
    <section aria-label="Vote">
      <h2 className="m-0 text-2xl font-semibold tracking-tight">Vote</h2>
      <div className="mt-5 grid items-start gap-6 lg:grid-cols-[1fr_22.5rem]">
        <div className="card border border-line bg-base-100 px-5 py-2 sm:px-6">
          {!network ? (
            <div className="skeleton my-4 h-40 w-full" />
          ) : (
            <ul className="m-0 list-none divide-y divide-line p-0">
              {network.proposals.slice(0, 5).map(p => (
                <ProposalRow key={p.id} p={p} />
              ))}
            </ul>
          )}
        </div>

        <div className="card h-fit border border-line bg-base-100 p-5">
          <h3 className="m-0 text-lg font-semibold">{isMine || !viewed ? "Your votes" : "Their votes"}</h3>
          {!viewed ? (
            <div className="mt-4">
              <ActionButton onClick={() => undefined}>Connect wallet</ActionButton>
            </div>
          ) : isError ? (
            <p className="mb-0 mt-3 text-down">Could not load votes.</p>
          ) : !operator ? (
            <div className="skeleton mt-4 h-28 w-full" />
          ) : (
            <>
              <div className="mt-3 text-4xl font-semibold tracking-tight tabular-nums">{fold(operator.votes)}</div>
              <dl className="m-0 mt-3 grid gap-1.5 text-sm">
                <div className="flex justify-between">
                  <dt className="text-muted">From vote locks</dt>
                  <dd className="m-0 tabular-nums">{fold(operator.lockVotes)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-muted">From nodes and airdrop</dt>
                  <dd className="m-0 tabular-nums">{fold(other)}</dd>
                </div>
                {operator.delegate !== zeroAddress && operator.delegate.toLowerCase() !== viewed.toLowerCase() && (
                  <div className="flex justify-between">
                    <dt className="text-muted">Lock votes given to</dt>
                    <dd className="m-0">{shortAddress(operator.delegate)}</dd>
                  </div>
                )}
              </dl>
              {isMine && hasLocks && operator.delegate === zeroAddress && (
                <ActionButton
                  className="btn-primary btn-sm mt-4 w-full"
                  busy={busy?.id === "votes" ? busy.label : undefined}
                  disabled={!!busy}
                  onClick={turnOnVotes}
                >
                  Turn on your lock votes
                </ActionButton>
              )}
              {isMine && (
                <div className="mt-4 border-t border-line pt-4">
                  <div className="flex justify-between text-sm text-muted">
                    <span>Lock FOLD for votes</span>
                    {free !== undefined && (
                      <button
                        className="link link-hover tabular-nums"
                        disabled={!!busy}
                        onClick={() => setInput(formatEther(free))}
                      >
                        Max {fold(free)}
                      </button>
                    )}
                  </div>
                  <input
                    className="mt-1 w-full bg-transparent text-3xl font-semibold tabular-nums outline-none placeholder:text-muted/50"
                    inputMode="decimal"
                    autoComplete="off"
                    placeholder="0"
                    aria-label="FOLD to lock"
                    value={input}
                    disabled={!!busy}
                    onChange={e => {
                      const v = e.target.value.replace(/,/g, "");
                      if (/^\d*\.?\d{0,18}$/.test(v)) setInput(v);
                    }}
                  />
                  <ActionButton
                    className="btn-primary mt-3 w-full"
                    busy={busy?.id === "lock" ? busy.label : undefined}
                    disabled={!!busy || amount < parseEther("1") || free === undefined || amount > free}
                    onClick={async () => {
                      if (await lockToVote(amount)) setInput("");
                    }}
                  >
                    {free !== undefined && amount > free ? "Not enough free FOLD" : "Lock"}
                  </ActionButton>
                  <p className="mb-0 mt-3 text-sm text-muted">Unlocking takes {position?.cooldownDays ?? 30} days.</p>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </section>
  );
};
