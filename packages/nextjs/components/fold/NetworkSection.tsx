"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { NodePanel } from "./NodePanel";
import { useEnsName } from "wagmi";
import { useNetwork } from "~~/hooks/fold/useFold";
import { useViewed } from "~~/hooks/fold/useViewed";
import { compactFold, day, shortAddress, usd } from "~~/utils/fold/format";
import type { Job, NetworkNode } from "~~/utils/fold/types";

const status = (job: Job) => (job.stage === 5 ? `${usd(job.pay)} each` : job.stage === 6 ? "Failed" : "Running now");

export const NetworkSection = () => {
  const { data, isError, error, refetch } = useNetwork();
  const { viewed } = useViewed();
  const router = useRouter();
  const [picked, setPicked] = useState<number>();
  const [hover, setHover] = useState<NetworkNode>();
  const { data: ens } = useEnsName({
    address: hover?.owner as `0x${string}` | undefined,
    chainId: 1,
    query: { enabled: !!hover, staleTime: Infinity },
  });

  const job = data?.jobs.find(j => j.number === picked);
  const me = viewed?.toLowerCase();
  const mine = (n: NetworkNode) => n.owner.toLowerCase() === me || n.operator.toLowerCase() === me;

  return (
    <section aria-label="Network">
      <h2 className="m-0 text-2xl font-semibold tracking-tight">Network</h2>
      <p className="mb-0 mt-2 max-w-prose text-muted">
        FOLD secures nodes that compute on encrypted data, like secret votes. Jobs pay the nodes.
      </p>
      {isError ? (
        <div className="mt-6 flex items-center gap-4">
          <p className="m-0 text-down">{error.message}</p>
          <button className="btn btn-sm" onClick={() => refetch()}>
            Try again
          </button>
        </div>
      ) : !data ? (
        <div className="skeleton mt-6 h-96 w-full" />
      ) : (
        <div className="mt-6 grid items-start gap-6 lg:grid-cols-[1fr_22.5rem]">
          <div className="card border border-line bg-base-100 p-5 sm:p-6">
            <dl className="m-0 grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-4">
              {[
                ["Active nodes", `${data.nodes.filter(n => n.active).length} of ${data.nodes.length}`],
                ["Bonded", `${compactFold(data.bonded)} FOLD`],
                ["Locked to vote", `${compactFold(data.voteLocked)} FOLD`],
                ["Jobs done", `${data.jobs.filter(j => j.stage === 5).length} of ${data.jobs.length}`],
              ].map(([label, value]) => (
                <div key={label}>
                  <dt className="text-sm text-muted">{label}</dt>
                  <dd className="m-0 mt-0.5 text-xl font-semibold tabular-nums">{value}</dd>
                </div>
              ))}
            </dl>

            <div className="mt-7 flex h-5 justify-between gap-4 text-sm text-muted">
              <span>{hover ? (ens ?? shortAddress(hover.owner)) : "Tickets per node"}</span>
              <span>
                {hover
                  ? hover.active
                    ? `${hover.tickets} ${hover.tickets === 1 ? "ticket" : "tickets"}`
                    : "Inactive"
                  : "More tickets, more jobs"}
              </span>
            </div>
            <div
              className="mt-2 grid grid-cols-[repeat(auto-fill,minmax(2.6rem,1fr))] gap-1.5"
              onPointerLeave={() => setHover(undefined)}
            >
              {data.nodes.map(n => (
                <button
                  key={n.operator}
                  onPointerEnter={() => setHover(n)}
                  onFocus={() => setHover(n)}
                  onBlur={() => setHover(undefined)}
                  onClick={() => router.push(`/?a=${n.owner}`, { scroll: false })}
                  aria-label={`Node of ${shortAddress(n.owner)}, ${n.active ? `${n.tickets} tickets` : "inactive"}${mine(n) ? ", yours" : ""}`}
                  className={`grid aspect-square cursor-pointer place-items-center rounded-lg text-sm font-semibold tabular-nums transition-opacity ${
                    n.active
                      ? mine(n)
                        ? "bg-up text-base-100"
                        : "bg-primary text-primary-content"
                      : `border border-dashed text-muted ${mine(n) ? "border-up" : "border-muted"}`
                  } ${job && !job.nodes.includes(n.operator) ? "opacity-20" : ""}`}
                >
                  {n.active ? n.tickets : ""}
                </button>
              ))}
            </div>
            <ul className="m-0 mt-3 flex list-none flex-wrap gap-x-5 gap-y-1 p-0 text-sm text-muted">
              <li className="flex items-center gap-2">
                <span className="size-2.5 rounded-sm bg-primary" /> Active
              </li>
              <li className="flex items-center gap-2">
                <span className="size-2.5 rounded-sm border border-dashed border-muted" /> Inactive
              </li>
              {data.nodes.some(mine) && (
                <li className="flex items-center gap-2">
                  <span className="size-2.5 rounded-sm bg-up" /> This wallet
                </li>
              )}
            </ul>

            <h3 className="m-0 mt-7 border-t border-line pt-5 text-lg font-semibold">Jobs</h3>
            <ul className="m-0 mt-2 list-none divide-y divide-line p-0">
              {data.jobs.slice(0, 8).map(j => (
                <li key={j.number}>
                  <button
                    className={`flex w-full items-center justify-between gap-4 rounded-md px-2 py-2.5 text-left ${
                      j.nodes.length ? "cursor-pointer hover:bg-base-200" : ""
                    } ${picked === j.number ? "bg-base-200" : ""}`}
                    disabled={!j.nodes.length}
                    aria-pressed={picked === j.number}
                    onClick={() => setPicked(picked === j.number ? undefined : j.number)}
                  >
                    <span>
                      <span className="font-semibold">Job {j.number}</span>
                      <span className="ml-3 whitespace-nowrap text-sm text-muted">{day(j.startedAt)}</span>
                    </span>
                    <span className="whitespace-nowrap text-right text-sm tabular-nums">
                      {j.nodes.length > 0 && (
                        <span className="mr-3 text-muted max-sm:hidden">{j.nodes.length} nodes</span>
                      )}
                      <span className={j.stage === 6 ? "text-down" : j.stage === 5 ? "" : "text-up"}>{status(j)}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
          <NodePanel network={data} />
        </div>
      )}
    </section>
  );
};
