"use client";

import { useState } from "react";
import { type Amount, LiquidityForm } from "./LiquidityForm";
import { LpPositions } from "./LpPositions";
import { type Handles, RangeChart } from "./RangeChart";
import { usePools } from "~~/hooks/fold/useFold";
import { useLiquidity } from "~~/hooks/fold/useLiquidity";
import { useScaffoldReadContract } from "~~/hooks/scaffold-eth";
import { compactUsd, percent, tokens, wholeUsd } from "~~/utils/fold/format";
import { POOLS, amountsAt, foldUsdAt, poolUsd, replay, tickToS, ticksFor, x96ToS } from "~~/utils/fold/liquidity";
import { START, STEPS, handleMove } from "~~/utils/fold/scale";
import type { Pool, PoolName } from "~~/utils/fold/types";

const AMOUNTS = [1_000, 10_000, 50_000];

export const EarnFees = () => {
  const { data: pools, isError, error, refetch } = usePools();
  const [name, setName] = useState<PoolName>("ETH");
  const pool = pools?.find(p => p.name === name);
  const actions = useLiquidity();

  return (
    <section aria-label="Earn fees">
      <h2 className="m-0 text-2xl font-semibold tracking-tight">Earn fees</h2>
      {isError ? (
        <div className="mt-6 flex items-center gap-4">
          <p className="m-0 text-down">{error.message}</p>
          <button className="btn btn-sm" onClick={() => refetch()}>
            Try again
          </button>
        </div>
      ) : !pools || !pool ? (
        <div className="skeleton mt-6 h-96 w-full" />
      ) : (
        <>
          <div className="mt-5 grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label="Pool">
            {pools.map(p => (
              <button
                key={p.name}
                role="radio"
                aria-checked={p.name === name}
                onClick={() => setName(p.name)}
                className={`card cursor-pointer border bg-base-100 p-5 text-left [&:not(:focus-visible)]:outline-none! ${p.name === name ? "border-primary" : "border-line"}`}
              >
                <span className="flex flex-wrap items-baseline justify-between gap-x-3">
                  <span className="text-lg font-semibold">FOLD/{p.name}</span>
                  <span className="text-sm text-muted">30 days</span>
                </span>
                <span className="mt-3 grid grid-cols-3 gap-3">
                  <Stat label="Pool" value={compactUsd(p.size)} />
                  <Stat label="Traded" value={compactUsd(p.volume30d)} />
                  <Stat label="Fees" value={compactUsd(p.fees30d)} />
                </span>
              </button>
            ))}
          </div>
          <Planner key={name} pool={pool} actions={actions} />
          <LpPositions pools={pools} actions={actions} />
        </>
      )}
    </section>
  );
};

const Stat = ({ label, value }: { label: string; value: string }) => (
  <span className="block">
    <span className="block text-sm text-muted">{label}</span>
    <span className="mt-0.5 block font-semibold tabular-nums">{value}</span>
  </span>
);

const Planner = ({ pool, actions }: { pool: Pool; actions: ReturnType<typeof useLiquidity> }) => {
  const [handles, setHandles] = useState<Handles>({ down: START, up: START });
  const [amount, setAmount] = useState<Amount>({ token: "USD", text: "10000" });
  const { data: slot } = useScaffoldReadContract({
    contractName: "StateView",
    functionName: "getSlot0",
    args: [POOLS[pool.name].id],
  });

  const s = slot ? x96ToS(slot[0]) : pool.history.s[pool.history.s.length - 1];
  const moves = { down: handleMove(handles.down), up: handleMove(handles.up) };
  const ticks = ticksFor(s, moves);
  const [lower, upper] = [tickToS(ticks.lower), tickToS(ticks.upper)];
  const quoteUnit = 10 ** POOLS[pool.name].decimals;

  // One amount drives everything. The rest follows from the range.
  const per = amountsAt(1, s, lower, upper);
  const typed = Number(amount.text) || 0;
  const liquidity =
    amount.token === "USD"
      ? typed / poolUsd(pool, per, 1)
      : amount.token === "FOLD"
        ? per[1] && (typed * 1e18) / per[1]
        : per[0] && (typed * quoteUnit) / per[0];
  const quote = (liquidity * per[0]) / quoteUnit;
  const fold = (liquidity * per[1]) / 1e18;
  const dollars = poolUsd(pool, [liquidity * per[0], liquidity * per[1]], 1);
  const past = replay(pool, dollars, moves);

  const now = foldUsdAt(pool, s);
  const change = (x: number) => percent(foldUsdAt(pool, x) / now - 1).slice(1);
  const allQuote = (liquidity * (1 / lower - 1 / upper)) / quoteUnit;
  const allFold = (liquidity * (upper - lower)) / 1e18;

  const move = (next: Handles) => {
    setHandles(next);
    // The side that was typed may no longer be needed. Keep the same dollars instead.
    if ((amount.token === "FOLD" && !next.up) || (amount.token === "QUOTE" && !next.down))
      setAmount({ token: "USD", text: String(Math.round(dollars)) });
  };

  return (
    <div className="mt-6 grid items-start gap-6 lg:grid-cols-[1fr_22.5rem]">
      <div className="card border border-line bg-base-100 p-5 sm:p-6">
        <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
          <div>
            <div className="text-muted tabular-nums">{wholeUsd(dollars)} would have made</div>
            <div className="mt-1 flex flex-wrap items-baseline gap-x-3">
              <span className="text-5xl font-semibold tracking-tight tabular-nums text-up" data-testid="past-fees">
                {wholeUsd(past.fees)}
              </span>
              <span>in the last 30 days</span>
            </div>
          </div>
          <div className="flex gap-6">
            <Stat label="Time earning" value={`${Math.round(past.active * 100)}%`} />
            <Stat label="Worth now" value={wholeUsd(past.endValue + past.fees)} />
            <Stat label="If not in pool" value={wholeUsd(past.held)} />
          </div>
        </div>

        <div className="mt-8">
          <RangeChart pool={pool} s={s} ticks={ticks} drag={{ handles, setHandles: move }} />
        </div>

        <div className="mt-7 grid gap-3 border-t border-line pt-5 sm:grid-cols-2" data-testid="outcomes">
          <div>
            <div className="text-sm text-muted">
              {handles.down >= STEPS
                ? "FOLD drops"
                : handles.down
                  ? `FOLD drops ${change(upper)}`
                  : "FOLD drops any amount"}
            </div>
            <div className="mt-1 text-xl font-semibold tabular-nums">
              {handles.down >= STEPS ? "More FOLD" : `${tokens(allFold)} FOLD`}
            </div>
            <div className="text-sm text-muted">
              {handles.down >= STEPS
                ? `${pool.name} keeps turning into FOLD`
                : handles.down
                  ? `All your ${pool.name} is now FOLD`
                  : "You keep your FOLD"}
            </div>
          </div>
          <div className="sm:text-right">
            <div className="text-sm text-muted">
              {handles.up >= STEPS
                ? "FOLD rises"
                : handles.up
                  ? `FOLD rises ${change(lower)}`
                  : "FOLD rises any amount"}
            </div>
            <div className="mt-1 text-xl font-semibold tabular-nums">
              {handles.up >= STEPS ? `More ${pool.name}` : `${tokens(allQuote)} ${pool.name}`}
            </div>
            <div className="text-sm text-muted">
              {handles.up >= STEPS
                ? `FOLD keeps turning into ${pool.name}`
                : handles.up
                  ? `All your FOLD is now ${pool.name}`
                  : `You keep your ${pool.name}`}
            </div>
          </div>
        </div>
      </div>

      <LiquidityForm
        pool={pool}
        s={s}
        moves={moves}
        amount={amount}
        setAmount={setAmount}
        presets={AMOUNTS}
        fold={fold}
        quote={quote}
        dollars={dollars}
        actions={actions}
      />
    </div>
  );
};
