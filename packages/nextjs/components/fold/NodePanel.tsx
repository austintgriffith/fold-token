"use client";

import { useRef, useState } from "react";
import { ActionButton } from "./ActionButton";
import { useNetwork, useOperator } from "~~/hooks/fold/useFold";
import { useNodeActions } from "~~/hooks/fold/useNodeActions";
import { useViewed } from "~~/hooks/fold/useViewed";
import { useScaffoldReadContract } from "~~/hooks/scaffold-eth";
import { fold, shortAddress, toNumber, usd, wholeUsd } from "~~/utils/fold/format";

type Network = NonNullable<ReturnType<typeof useNetwork>["data"]>;

/** Nodes, pay and tickets for whichever wallet is being viewed. */
export const NodePanel = ({ network }: { network: Network }) => {
  const { viewed, connected, isMine } = useViewed();
  const { data: operator, isError } = useOperator(viewed);
  const { claimPay, addTickets, claimExit, busy } = useNodeActions();
  const dialog = useRef<HTMLDialogElement>(null);
  const [target, setTarget] = useState<string>();
  const [count, setCount] = useState(1);
  const { data: ticketPrice } = useScaffoldReadContract({
    contractName: "BondingRegistry",
    functionName: "ticketPrice",
  });
  const { data: susds } = useScaffoldReadContract({
    contractName: "SUSDS",
    functionName: "balanceOf",
    args: [connected],
    query: { enabled: !!connected && isMine },
  });

  const pay = operator?.rewards.reduce((t, r) => t + BigInt(r.amount), 0n) ?? 0n;
  const cost = ticketPrice ? ticketPrice * BigInt(count) : 0n;
  const canAfford = susds !== undefined && cost > 0n && susds >= cost;
  const label = (id: string) => (busy?.id === id ? busy.label : undefined);
  const jobsOf = (node: string) => network.jobs.filter(j => j.nodes.includes(node)).length;

  return (
    <div className="card h-fit border border-line bg-base-100 p-5">
      <h3 className="m-0 text-lg font-semibold">{isMine || !viewed ? "Your nodes" : "Their nodes"}</h3>
      {!viewed ? (
        <div className="mt-4">
          <ActionButton onClick={() => undefined}>Connect wallet</ActionButton>
        </div>
      ) : isError ? (
        <p className="mb-0 mt-3 text-down">Could not load nodes.</p>
      ) : !operator ? (
        <div className="skeleton mt-4 h-28 w-full" />
      ) : (
        <>
          {pay > 0n && (
            <div className="mt-4 flex items-center justify-between gap-4 rounded-field bg-base-200 p-4">
              <div>
                <div className="text-2xl font-semibold tabular-nums text-up">{usd(toNumber(pay))}</div>
                <div className="text-sm text-muted">Unclaimed pay</div>
              </div>
              {isMine && (
                <ActionButton
                  className="btn-primary btn-sm"
                  busy={label("pay")}
                  disabled={!!busy}
                  onClick={() => claimPay(operator.rewards.map(r => r.id))}
                >
                  Claim
                </ActionButton>
              )}
            </div>
          )}
          {operator.nodes.length > 0 && (
            <ul className="m-0 mt-2 list-none divide-y divide-line p-0">
              {operator.nodes.map(n => {
                const exitReady = n.claimableBond !== "0" || n.claimableTickets !== "0";
                const owned = isMine && n.owner.toLowerCase() === viewed.toLowerCase();
                return (
                  <li key={n.operator} className="flex items-center justify-between gap-3 py-3">
                    <div>
                      <div className="flex items-center gap-2 font-semibold tabular-nums">
                        <span className={`size-2 rounded-full ${n.active ? "bg-up" : "bg-down"}`} />
                        {shortAddress(n.operator)}
                      </div>
                      <div className="text-sm text-muted tabular-nums">
                        {n.registered
                          ? `${n.active ? "Active" : "Inactive"}, ${n.tickets} ${n.tickets === 1 ? "ticket" : "tickets"}, ${jobsOf(n.operator)} ${jobsOf(n.operator) === 1 ? "job" : "jobs"}`
                          : exitReady
                            ? `${fold(n.claimableBond)} FOLD ready`
                            : `${fold(n.exitingBond)} FOLD leaving`}
                      </div>
                    </div>
                    {owned &&
                      (exitReady ? (
                        <ActionButton
                          className="btn-primary btn-sm"
                          busy={label(`exit-${n.operator}`)}
                          disabled={!!busy}
                          onClick={() => claimExit(n.operator)}
                        >
                          Take back
                        </ActionButton>
                      ) : (
                        n.registered && (
                          <ActionButton
                            className="btn-soft btn-sm"
                            busy={label(`tickets-${n.operator}`)}
                            disabled={!!busy}
                            onClick={() => {
                              setTarget(n.operator);
                              setCount(1);
                              dialog.current?.showModal();
                            }}
                          >
                            Add tickets
                          </ActionButton>
                        )
                      ))}
                  </li>
                );
              })}
            </ul>
          )}
          {operator.nodes.length === 0 && <p className="mb-0 mt-3 text-muted">No nodes on this wallet.</p>}
        </>
      )}

      <div className="mt-4 border-t border-line pt-4 text-sm">
        <div className="flex justify-between">
          <span className="text-muted">To start a node</span>
          <span className="tabular-nums">{fold(network.requiredBond)} FOLD</span>
        </div>
        <div className="mt-1.5 flex justify-between">
          <span className="text-muted">Each ticket</span>
          <span className="tabular-nums">{wholeUsd(network.ticketUsd)} in sUSDS</span>
        </div>
        <a
          className="btn btn-soft btn-sm mt-4 w-full"
          href="https://docs.theinterfold.com/operate"
          target="_blank"
          rel="noreferrer"
        >
          How to run a node
        </a>
      </div>

      <dialog ref={dialog} className="modal" aria-labelledby="tickets-title">
        <div className="modal-box">
          <h3 id="tickets-title" className="m-0 text-xl font-semibold">
            Add tickets to {target && shortAddress(target)}
          </h3>
          <div className="mt-5 flex items-center justify-between gap-4">
            <div className="join">
              <button
                className="btn join-item"
                aria-label="One less"
                disabled={count <= 1}
                onClick={() => setCount(count - 1)}
              >
                −
              </button>
              <span className="join-item grid w-14 place-items-center bg-base-200 text-lg font-semibold tabular-nums">
                {count}
              </span>
              <button className="btn join-item" aria-label="One more" onClick={() => setCount(count + 1)}>
                +
              </button>
            </div>
            <div className="text-right">
              <div className="text-lg font-semibold tabular-nums">{fold(cost)} sUSDS</div>
              <div className="text-sm text-muted tabular-nums">
                {wholeUsd(network.ticketUsd * count)}, you have {fold(susds ?? 0n)} sUSDS
              </div>
            </div>
          </div>
          <p className="mb-0 mt-5 text-sm text-muted">
            Getting it back takes 30 days. You can lose it if the node cheats.
          </p>
          <form method="dialog" className="modal-action">
            <button className="btn btn-ghost">Cancel</button>
            <button
              className="btn btn-primary"
              disabled={!canAfford}
              onClick={() => target && addTickets(target, cost)}
            >
              {canAfford ? "Add tickets" : "Not enough sUSDS"}
            </button>
          </form>
        </div>
        <form method="dialog" className="modal-backdrop">
          <button>Close</button>
        </form>
      </dialog>
    </div>
  );
};
