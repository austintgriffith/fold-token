"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ActionButton } from "./ActionButton";
import { Address, AddressInput } from "@scaffold-ui/components";
import { isAddress } from "viem";
import { mainnet } from "viem/chains";
import { useMarket, usePosition } from "~~/hooks/fold/useFold";
import { useViewed } from "~~/hooks/fold/useViewed";
import { useVoteLocks } from "~~/hooks/fold/useVoteLocks";
import { day, fold, toNumber, usd } from "~~/utils/fold/format";
import type { Exit, VoteLock } from "~~/utils/fold/types";

const sum = (xs: { amount: string }[]) => xs.reduce((t, x) => t + BigInt(x.amount), 0n);

export const Holdings = () => {
  const router = useRouter();
  const { viewed, connected, isMine, lookup } = useViewed();
  const [input, setInput] = useState("");
  const { data: p, isError, error, refetch } = usePosition(viewed);
  const { data: market } = useMarket("1W");
  const { unlock, claim, relock, busy } = useVoteLocks();
  const dialog = useRef<HTMLDialogElement>(null);
  const [pending, setPending] = useState<VoteLock[]>([]);
  const undo = useRef<HTMLDialogElement>(null);
  const [undoing, setUndoing] = useState<Exit>();

  const value = (wei: bigint | string) => (market ? usd(toNumber(wei) * market.price) : "No price");
  const ask = (locks: VoteLock[]) => {
    setPending(locks);
    dialog.current?.showModal();
  };
  const show = (address: string) => {
    if (isAddress(address, { strict: false })) router.push(`/?a=${address}`, { scroll: false });
  };

  const voting = p ? sum(p.voteLocks) : 0n;
  const exiting = p ? sum(p.exits) : 0n;
  const parts = p
    ? [
        { key: "Free to sell", color: "bg-up", amount: BigInt(p.sellable) },
        { key: "Unlocking", color: "bg-primary", amount: exiting },
        { key: "Vote locks", color: "bg-secondary", amount: voting },
        { key: "Airdrop lock", color: "bg-warning", amount: BigInt(p.walletLocked) },
        { key: "Bonded", color: "bg-muted", amount: BigInt(p.bonded) },
      ].filter(x => x.amount > 0n)
    : [];
  const total = parts.reduce((t, x) => t + x.amount, 0n);
  const actionsBusy = busy && !/^(claim|relock)-/.test(busy) ? busy : undefined;

  return (
    <section aria-label="FOLD holdings">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h2 className="m-0 text-2xl font-semibold tracking-tight">{isMine ? "Your FOLD" : "FOLD holdings"}</h2>
        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
          <div className="min-w-0 grow sm:w-80 [&>div]:rounded-field">
            <AddressInput
              value={input}
              placeholder="Look up atg.eth or 0x…"
              onChange={v => {
                setInput(v);
                show(v);
              }}
            />
          </div>
          {lookup && connected && !isMine && (
            <button
              className="btn btn-sm btn-ghost"
              onClick={() => {
                setInput("");
                router.push("/", { scroll: false });
              }}
            >
              Show mine
            </button>
          )}
        </div>
      </div>

      {!viewed ? (
        <div className="mt-6 flex flex-col items-start gap-4 border-t border-line pt-6">
          <p className="m-0 max-w-prose text-muted">See what you can really sell.</p>
          <ActionButton className="btn-primary" onClick={() => undefined}>
            Connect wallet
          </ActionButton>
        </div>
      ) : isError ? (
        <div className="mt-6 flex items-center gap-4 border-t border-line pt-6">
          <p className="m-0 text-down">{error.message}</p>
          <button className="btn btn-sm" onClick={() => refetch()}>
            Try again
          </button>
        </div>
      ) : !p ? (
        <div className="mt-6 grid gap-4">
          <div className="skeleton h-14 w-64" />
          <div className="skeleton h-4 w-full" />
          <div className="skeleton h-40 w-full" />
        </div>
      ) : (
        <>
          <div className="mt-5">
            <Address address={p.address} chain={mainnet} />
          </div>
          {total === 0n ? (
            <p className="text-muted">This wallet has no FOLD.</p>
          ) : (
            <>
              <div className="mt-5 grid gap-6 sm:grid-cols-2">
                <div>
                  <div className="text-sm text-muted">Free to sell now</div>
                  <div className="mt-1 text-4xl font-semibold tracking-tight tabular-nums text-up">
                    {fold(p.sellable)}
                  </div>
                  <div className="text-sm text-muted tabular-nums">{value(p.sellable)}</div>
                </div>
                <div>
                  <div className="text-sm text-muted">Total FOLD</div>
                  <div className="mt-1 text-4xl font-semibold tracking-tight tabular-nums">{fold(total)}</div>
                  <div className="text-sm text-muted tabular-nums">{value(total)}</div>
                </div>
              </div>

              <div className="mt-6 flex h-3 gap-0.5 overflow-hidden rounded-full" aria-hidden="true">
                {parts.map(x => (
                  <div
                    key={x.key}
                    className={`min-w-1 ${x.color}`}
                    style={{ flexGrow: toNumber(x.amount) / toNumber(total), flexBasis: 0 }}
                  />
                ))}
              </div>
              <ul className="m-0 mt-3 flex list-none flex-wrap gap-x-5 gap-y-1 p-0 text-sm">
                {parts.map(x => (
                  <li key={x.key} className="flex items-center gap-2">
                    <span className={`size-2.5 rounded-full ${x.color}`} />
                    <span className="text-muted">{x.key}</span>
                    <span className="tabular-nums">{fold(x.amount)}</span>
                  </li>
                ))}
              </ul>

              <div className="mt-8 grid items-start gap-6 lg:grid-cols-2">
                {p.voteLocks.length > 0 && (
                  <div className="card border border-line bg-base-100 p-5">
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <h3 className="m-0 text-lg font-semibold">Vote locks</h3>
                        <p className="mb-0 mt-1 text-sm text-muted">Unlocking takes {p.cooldownDays} days.</p>
                      </div>
                      {isMine && p.voteLocks.length > 1 && (
                        <ActionButton
                          className="btn-primary btn-sm shrink-0"
                          busy={actionsBusy}
                          disabled={!!busy}
                          onClick={() => ask(p.voteLocks)}
                        >
                          Unlock all
                        </ActionButton>
                      )}
                    </div>
                    <ul className="m-0 mt-3 list-none divide-y divide-line p-0">
                      {p.voteLocks.map(l => (
                        <li key={l.id} className="flex items-center justify-between gap-4 py-3">
                          <div>
                            <div className="font-semibold tabular-nums">{fold(l.amount)} FOLD</div>
                            <div className="text-sm text-muted tabular-nums">
                              {value(l.amount)}, lock #{l.id}
                            </div>
                          </div>
                          {isMine && (
                            <ActionButton className="btn-soft btn-sm" disabled={!!busy} onClick={() => ask([l])}>
                              Unlock
                            </ActionButton>
                          )}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {p.exits.length > 0 && (
                  <div className="card border border-line bg-base-100 p-5">
                    <h3 className="m-0 text-lg font-semibold">Unlocking</h3>
                    <ul className="m-0 mt-3 list-none divide-y divide-line p-0">
                      {p.exits.map(e => (
                        <li key={e.id} className="flex items-center justify-between gap-4 py-3">
                          <div>
                            <div className="font-semibold tabular-nums">{fold(e.amount)} FOLD</div>
                            <div className="text-sm text-muted tabular-nums">
                              {value(e.amount)}, lock #{e.id}
                            </div>
                          </div>
                          {e.ready && isMine ? (
                            <ActionButton
                              className="btn-primary btn-sm"
                              busy={busy === `claim-${e.id}` ? "Claiming…" : undefined}
                              disabled={!!busy}
                              onClick={() => claim(e.id)}
                            >
                              Claim
                            </ActionButton>
                          ) : (
                            <div className="flex items-center gap-3 text-right text-sm text-muted">
                              {e.ready ? "Ready to claim" : day(e.readyAt)}
                              {isMine && (
                                <ActionButton
                                  className="btn-soft btn-sm"
                                  busy={busy === `relock-${e.id}` ? "Undoing…" : undefined}
                                  disabled={!!busy}
                                  onClick={() => {
                                    setUndoing(e);
                                    undo.current?.showModal();
                                  }}
                                >
                                  Undo
                                </ActionButton>
                              )}
                            </div>
                          )}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {(BigInt(p.walletLocked) > 0n || BigInt(p.bonded) > 0n) && (
                  <div className="card border border-line bg-base-100 p-5">
                    <h3 className="m-0 text-lg font-semibold">Unlocks on its own</h3>
                    <ul className="m-0 mt-1 list-none divide-y divide-line p-0">
                      {BigInt(p.walletLocked) > 0n && (
                        <li className="py-3">
                          <div className="font-semibold tabular-nums">{fold(p.walletLocked)} FOLD in your wallet</div>
                          <div className="text-sm text-muted">
                            {p.unlocksPerDay > 0
                              ? `+${Math.round(p.unlocksPerDay).toLocaleString("en-US")} a day until ${day(p.unlockedBy)}`
                              : p.unlockedBy
                                ? `Unlocks by ${day(p.unlockedBy)}`
                                : "Held by the token contract."}
                          </div>
                        </li>
                      )}
                      {BigInt(p.bonded) > 0n && (
                        <li className="flex items-center justify-between gap-4 py-3">
                          <div>
                            <div className="font-semibold tabular-nums">{fold(p.bonded)} FOLD bonded to nodes</div>
                            <div className="text-sm text-muted">
                              {BigInt(p.walletLocked) > 0n
                                ? "Unbonding won't free any to sell"
                                : "Unbond on the Interfold dashboard"}
                            </div>
                          </div>
                          <a
                            className="btn btn-sm btn-soft shrink-0"
                            href="https://dashboard.theinterfold.com/#operator"
                            target="_blank"
                            rel="noreferrer"
                          >
                            Manage
                          </a>
                        </li>
                      )}
                    </ul>
                  </div>
                )}
              </div>
            </>
          )}

          <dialog ref={dialog} className="modal" aria-labelledby="unlock-title">
            <div className="modal-box">
              <h3 id="unlock-title" className="m-0 text-xl font-semibold">
                Unlock {fold(sum(pending))} FOLD?
              </h3>
              <ul className="my-4 grid list-disc gap-2 pl-5">
                <li>Ready in {p.cooldownDays} days</li>
                <li>You lose {fold(sum(pending))} votes now</li>
                <li>{pending.length + 1} wallet prompts at most</li>
              </ul>
              <form method="dialog" className="modal-action">
                <button className="btn btn-ghost">Cancel</button>
                <button className="btn btn-primary" onClick={() => unlock(pending)}>
                  Start unlock
                </button>
              </form>
            </div>
            <form method="dialog" className="modal-backdrop">
              <button>Close</button>
            </form>
          </dialog>

          <dialog ref={undo} className="modal" aria-labelledby="undo-title">
            <div className="modal-box">
              <h3 id="undo-title" className="m-0 text-xl font-semibold">
                Lock {fold(undoing?.amount ?? 0n)} FOLD again?
              </h3>
              <ul className="my-4 grid list-disc gap-2 pl-5">
                <li>You get the votes back</li>
                <li>Unlocking later starts a new {p.cooldownDays}-day wait</li>
              </ul>
              <form method="dialog" className="modal-action">
                <button className="btn btn-ghost">Cancel</button>
                <button className="btn btn-primary" onClick={() => undoing && relock(undoing.id)}>
                  Lock again
                </button>
              </form>
            </div>
            <form method="dialog" className="modal-backdrop">
              <button>Close</button>
            </form>
          </dialog>
        </>
      )}
    </section>
  );
};
