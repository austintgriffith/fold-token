"use client";

import { useState } from "react";
import { DepthChart } from "./DepthChart";
import { LiquidityForm } from "./LiquidityForm";
import { LpPositions } from "./LpPositions";
import { usePools } from "~~/hooks/fold/useFold";
import { useLiquidity } from "~~/hooks/fold/useLiquidity";
import { compactUsd, price } from "~~/utils/fold/format";
import { WIDTHS, foldUsdAt, replay, tickToS, ticksFor } from "~~/utils/fold/liquidity";
import type { PoolName } from "~~/utils/fold/types";

const whole = (n: number) => `$${Math.round(n).toLocaleString("en-US")}`;
const AMOUNTS = [1_000, 10_000, 50_000];

export const EarnFees = () => {
  const { data: pools, isError, error, refetch } = usePools();
  const [name, setName] = useState<PoolName>("ETH");
  const [stop, setStop] = useState(WIDTHS.indexOf(2));
  const [foldOnly, setFoldOnly] = useState(false);
  const [dollars, setDollars] = useState(10_000);
  const liquidity = useLiquidity();

  const pool = pools?.find(p => p.name === name);
  const width = WIDTHS[stop];

  const body = () => {
    if (isError)
      return (
        <div className="mt-6 flex items-center gap-4">
          <p className="m-0 text-down">{error.message}</p>
          <button className="btn btn-sm" onClick={() => refetch()}>
            Try again
          </button>
        </div>
      );
    if (!pools || !pool) return <div className="skeleton mt-6 h-96 w-full" />;

    const s = pool.history.s[pool.history.s.length - 1];
    const ticks = ticksFor(s, width, foldOnly);
    const usdAt = (tick: number) => foldUsdAt(pool, tickToS(tick));
    const past = replay(pool, dollars, width, foldOnly);
    const move = pool.foldUsd[1] / pool.foldUsd[0] - 1;
    const rangeText = width ? `${price(usdAt(ticks.upper))} to ${price(usdAt(ticks.lower))}` : "Any price";

    return (
      <>
        <div className="mt-6 grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label="Pool">
          {pools.map(p => (
            <button
              key={p.name}
              role="radio"
              aria-checked={p.name === name}
              onClick={() => setName(p.name)}
              className={`card cursor-pointer border [&:not(:focus-visible)]:outline-none! bg-base-100 p-5 text-left ${p.name === name ? "border-primary" : "border-line"}`}
            >
              <span className="text-lg font-semibold">FOLD/{p.name}</span>
              <span className="mt-3 grid grid-cols-3 gap-3 text-sm">
                {[
                  ["In the pool", p.size],
                  ["Traded, 30 days", p.volume30d],
                  ["Fees paid, 30 days", p.fees30d],
                ].map(([label, n]) => (
                  <span key={label} className="flex flex-col justify-between">
                    <span className="text-muted">{label}</span>
                    <span className="mt-0.5 text-base font-semibold tabular-nums">{compactUsd(Number(n))}</span>
                  </span>
                ))}
              </span>
            </button>
          ))}
        </div>

        <div className="mt-6 grid items-start gap-6 lg:grid-cols-[1fr_22.5rem]">
          <div className="card border border-line bg-base-100 p-5 sm:p-6">
            <div className="flex flex-wrap items-center gap-2 text-muted">
              {AMOUNTS.map(a => (
                <button
                  key={a}
                  aria-pressed={dollars === a}
                  onClick={() => setDollars(a)}
                  className={`btn btn-sm ${dollars === a ? "btn-neutral" : "btn-ghost"}`}
                >
                  {whole(a)}
                </button>
              ))}
              <span>would have made</span>
            </div>
            <div className="mt-2 flex flex-wrap items-baseline gap-x-3">
              <span className="text-5xl font-semibold tracking-tight tabular-nums text-up" data-testid="past-fees">
                {whole(past.fees)}
              </span>
              <span className="text-lg">in fees over the last 30 days</span>
            </div>
            <p className="mb-0 mt-3 text-sm text-muted">
              Earning {Math.round(past.active * 100)}% of the time. FOLD went {move < 0 ? "down" : "up"}{" "}
              {Math.abs(move * 100).toFixed(0)}%, so with fees you&apos;d now have{" "}
              <span className="font-semibold text-base-content tabular-nums">{whole(past.endValue + past.fees)}</span>.
              Without the pool: <span className="tabular-nums">{whole(past.held)}</span>.
            </p>

            <div className="mt-7">
              <DepthChart pool={pool} s={s} range={ticks} />
            </div>

            <label className="mt-7 block">
              <span className="flex justify-between gap-4 text-sm">
                <span className="text-muted">Earns while FOLD is</span>
                <span className="font-semibold tabular-nums">{rangeText}</span>
              </span>
              <input
                type="range"
                className="range range-primary range-sm mt-3 w-full"
                min={0}
                max={WIDTHS.length - 1}
                value={stop}
                aria-label="Range tightness"
                aria-valuetext={rangeText}
                onChange={e => setStop(Number(e.target.value))}
              />
              <span className="mt-1.5 flex justify-between text-sm text-muted">
                <span>Wide: safer, earns less</span>
                <span className="text-right">Tight: earns more, stops sooner</span>
              </span>
            </label>
            <p className="mb-0 mt-5 text-sm text-muted">
              Past fees, not a promise. If the price leaves your range, you stop earning.
            </p>
          </div>

          <LiquidityForm pool={pool} width={width} foldOnly={foldOnly} setFoldOnly={setFoldOnly} actions={liquidity} />
        </div>
      </>
    );
  };

  return (
    <section aria-label="Earn fees">
      <h2 className="m-0 text-2xl font-semibold tracking-tight">Earn fees</h2>
      <p className="mb-0 mt-2 max-w-prose text-muted">
        Put FOLD in a pool and get a cut of every trade. These are the two big pools.
      </p>
      {body()}
      {pools && <LpPositions pools={pools} actions={liquidity} />}
    </section>
  );
};
