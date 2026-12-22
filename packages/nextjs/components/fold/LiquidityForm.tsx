"use client";

import { useState } from "react";
import { ActionButton } from "./ActionButton";
import { formatEther, parseEther } from "viem";
import { useAccount, useBalance } from "wagmi";
import { ETH_GAS_RESERVE, planAdd, type useLiquidity } from "~~/hooks/fold/useLiquidity";
import { useScaffoldReadContract } from "~~/hooks/scaffold-eth";
import { fold, price, toNumber, usd } from "~~/utils/fold/format";
import { POOLS, foldUsdAt, tickToS, x96ToS } from "~~/utils/fold/liquidity";
import type { Pool } from "~~/utils/fold/types";

type Props = {
  pool: Pool;
  width: number;
  foldOnly: boolean;
  setFoldOnly: (on: boolean) => void;
  actions: ReturnType<typeof useLiquidity>;
};
const eth = (wei: bigint) => toNumber(wei).toLocaleString("en-US", { maximumSignificantDigits: 4 });

export const LiquidityForm = ({ pool, width, foldOnly, setFoldOnly, actions }: Props) => {
  const { address } = useAccount();
  const [input, setInput] = useState("");
  const { approve, add, busy, approved } = actions;
  const { data: ethBalance } = useBalance({ address, chainId: 1, query: { refetchInterval: 12_000 } });
  const { data } = useScaffoldReadContract({
    contractName: "FOLD",
    functionName: "transferableBalanceOf",
    args: [address],
    query: { enabled: !!address },
  });
  const sellable = data as bigint | undefined;
  const { data: slot } = useScaffoldReadContract({
    contractName: "StateView",
    functionName: "getSlot0",
    args: [POOLS.ETH.id],
  });
  const s = slot && x96ToS(slot[0]);

  const amount = input && input !== "." ? parseEther(input) : 0n;
  const plan = s && amount ? planAdd(amount, sellable ?? 0n, s, width, foldOnly) : undefined;
  const tooMuch = sellable !== undefined && amount > sellable;
  const shortEth = !!plan && !!ethBalance && plan.ethMax + ETH_GAS_RESERVE > ethBalance.value;
  const needsApproval = !!plan && approved !== undefined && approved < plan.foldMax;
  const value = plan ? toNumber(amount) * pool.foldUsd[1] + toNumber(plan.eth) * pool.quoteUsd[1] : 0;
  const busyHere = busy && !/^(collect|remove)-/.test(busy) ? busy : undefined;

  const label = !amount
    ? "Enter an amount"
    : tooMuch
      ? "More than you have free"
      : shortEth
        ? "Not enough ETH"
        : !plan || sellable === undefined || approved === undefined || !ethBalance
          ? "Getting price…"
          : needsApproval
            ? "Approve FOLD"
            : "Add liquidity";

  return (
    <div className="card h-fit border border-line bg-base-100 p-5">
      <div className="grid grid-cols-2 gap-1 rounded-field bg-base-200 p-1" role="tablist">
        {[false, true].map(only => (
          <button
            key={String(only)}
            role="tab"
            aria-selected={foldOnly === only}
            disabled={!!busy}
            onClick={() => setFoldOnly(only)}
            className={`btn btn-sm border-0 ${foldOnly === only ? "bg-base-100 shadow-sm" : "btn-ghost text-muted"}`}
          >
            {only ? "FOLD only" : `FOLD + ${pool.name}`}
          </button>
        ))}
      </div>
      <p className="mb-0 mt-4 text-sm text-muted">
        {foldOnly
          ? "Starts just above today's price. Your FOLD sells bit by bit as the price goes up, and earns fees as it does."
          : "Your mix shifts with the price. If FOLD goes up you end up with less FOLD, if it goes down, more."}
      </p>

      {pool.name === "USDC" ? (
        <a
          className="btn btn-primary btn-lg mt-5 w-full"
          href={`https://app.uniswap.org/explore/pools/ethereum/${pool.id}`}
          target="_blank"
          rel="noreferrer"
        >
          Add on Uniswap
        </a>
      ) : (
        <>
          <div className="mt-5">
            <span className="flex justify-between text-sm text-muted">
              <span>You put in</span>
              {address && sellable !== undefined && (
                <button
                  type="button"
                  className="link link-hover tabular-nums"
                  disabled={!!busy}
                  onClick={() => setInput(formatEther(sellable))}
                >
                  Max {fold(sellable)}
                </button>
              )}
            </span>
            <span className="mt-1 flex items-baseline gap-3">
              <input
                className="w-full min-w-0 bg-transparent text-4xl font-semibold tabular-nums outline-none placeholder:text-muted/50"
                inputMode="decimal"
                placeholder="0"
                autoComplete="off"
                aria-label="FOLD to add"
                value={input}
                disabled={!!busy}
                onChange={e => {
                  const v = e.target.value.replace(/,/g, "");
                  if (/^\d*\.?\d{0,18}$/.test(v)) setInput(v);
                }}
              />
              <span className="text-lg font-semibold">FOLD</span>
            </span>
          </div>
          {!foldOnly && (
            <div className="mt-3 flex items-baseline justify-between border-t border-line pt-3">
              <span className="text-2xl font-semibold tabular-nums">{plan ? eth(plan.eth) : "0"}</span>
              <span className="text-lg font-semibold">ETH</span>
            </div>
          )}
          <dl className="my-4 grid gap-2 text-sm">
            <div className="flex justify-between">
              <dt className="text-muted">Total</dt>
              <dd className="m-0 tabular-nums">{usd(value)}</dd>
            </div>
            {plan && width > 0 && (
              <div className="flex justify-between">
                <dt className="text-muted">Earns between</dt>
                <dd className="m-0 tabular-nums">
                  {[plan.ticks.upper, plan.ticks.lower].map(t => price(foldUsdAt(pool, tickToS(t)))).join(" and ")}
                </dd>
              </div>
            )}
          </dl>
          <ActionButton
            className="btn-primary btn-lg w-full"
            busy={busyHere}
            disabled={
              !plan || tooMuch || shortEth || !!busy || sellable === undefined || approved === undefined || !ethBalance
            }
            onClick={async () => {
              if (!plan || sellable === undefined) return;
              if (needsApproval) await approve(plan.foldMax);
              else if (await add(amount, sellable, width, foldOnly)) setInput("");
            }}
          >
            {label}
          </ActionButton>
          <p className="mb-0 mt-3 text-sm text-muted">
            {foldOnly ? "" : "Your wallet may show slightly more ETH. The extra comes right back. "}
            Take it out any time.
          </p>
        </>
      )}
    </div>
  );
};
