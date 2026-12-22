"use client";

import { useMemo, useState } from "react";
import { compactUsd, percent, price } from "~~/utils/fold/format";
import { type Ticks, amountsAt, foldUsdAt, poolUsd, tickToS } from "~~/utils/fold/liquidity";
import { MIN_GAP, STEPS, moveAt, placeOf } from "~~/utils/fold/scale";
import type { Pool } from "~~/utils/fold/types";

const SIDE = 24; // bars on each side of the price

export type Handles = { down: number; up: number };
type Props = {
  pool: Pool;
  s: number;
  ticks: Ticks;
  /** Leave out to show a range that is already set. */
  drag?: { handles: Handles; setHandles: (h: Handles) => void };
};

/** The pool's liquidity at each FOLD price, and the range that earns. With `drag`, either edge moves. */
export const RangeChart = ({ pool, s, ticks, drag }: Props) => {
  const [hover, setHover] = useState<number>();
  const bars = useMemo(() => {
    const edge = (i: number) => {
      const u = (i - SIDE) / SIDE;
      return Math.sign(u) * moveAt(Math.abs(u)); // log of FOLD price over today's
    };
    return Array.from({ length: SIDE * 2 }, (_, i) => {
      const [from, to] = [edge(i), edge(i + 1)];
      const [sHigh, sLow] = [s * Math.exp(-from / 2), s * Math.exp(-to / 2)];
      let usd = 0;
      for (const d of pool.depth) {
        const a = Math.max(tickToS(d.from), sLow);
        const b = Math.min(tickToS(d.to), sHigh);
        if (a < b) usd += poolUsd(pool, amountsAt(d.liquidity, s, a, b), 1);
      }
      // Bars cover different spans, so compare them per 1% of price.
      return { perPercent: (usd / (to - from)) * 0.01, s: Math.sqrt(sHigh * sLow) };
    });
  }, [pool, s]);
  const max = Math.max(...bars.map(b => b.perPercent), 1);

  const now = foldUsdAt(pool, s);
  const place = (tick: number) => placeOf(Math.log(foldUsdAt(pool, tickToS(tick)) / now));
  const left = drag ? 50 - (drag.handles.down / STEPS) * 50 : place(ticks.upper);
  const right = drag ? 50 + (drag.handles.up / STEPS) * 50 : place(ticks.lower);
  const end = (tick: number, step: number | undefined, none: string) => {
    if (step === undefined ? Math.abs(tick) > 800_000 : step >= STEPS) return { price: none, change: "No limit" };
    const p = foldUsdAt(pool, tickToS(tick));
    return { price: price(p), change: step === 0 ? "Now" : percent(p / now - 1) };
  };
  const low = end(ticks.upper, drag?.handles.down, "$0");
  const high = end(ticks.lower, drag?.handles.up, "∞");
  const h = hover === undefined ? undefined : bars[hover];

  return (
    <div>
      <div className="flex justify-between gap-4 tabular-nums">
        <div>
          <div className="text-xl font-semibold">{low.price}</div>
          <div className="text-sm text-muted">{low.change}</div>
        </div>
        <div className="self-end text-center text-sm text-muted">
          {h ? `${compactUsd(h.perPercent)} per 1% at ${price(foldUsdAt(pool, h.s))}` : `${price(now)} now`}
        </div>
        <div className="text-right">
          <div className="text-xl font-semibold">{high.price}</div>
          <div className="text-sm text-muted">{high.change}</div>
        </div>
      </div>

      <div className="relative mx-3 mt-3 mb-3">
        <div
          className="flex h-40 items-end gap-0.5 border-b border-line"
          role="img"
          aria-label="Pool liquidity by FOLD price"
          onPointerLeave={() => setHover(undefined)}
        >
          {bars.map((b, i) => {
            const middle = ((i + 0.5) / (SIDE * 2)) * 100;
            return (
              <div key={i} className="flex h-full flex-1 items-end" onPointerEnter={() => setHover(i)}>
                <div
                  className={`w-full rounded-t-[3px] ${middle > left && middle < right ? "bg-primary" : "bg-muted/35"} ${hover === i ? "opacity-70" : ""}`}
                  style={{ height: b.perPercent ? `${Math.max((b.perPercent / max) * 100, 1)}%` : 0 }}
                />
              </div>
            );
          })}
        </div>
        <div className="pointer-events-none absolute inset-y-0 left-1/2 border-l border-dashed border-base-content" />
        <div
          className="pointer-events-none absolute inset-y-0 border-x-2 border-primary bg-primary/10"
          style={{ left: `${left}%`, right: `${100 - right}%` }}
        />
        {drag && <Sliders {...drag} low={`${low.price}, ${low.change}`} high={`${high.price}, ${high.change}`} />}
      </div>
    </div>
  );
};

/** One native slider per side, so each edge moves alone and keyboards work. */
const Sliders = ({ handles, setHandles, low, high }: NonNullable<Props["drag"]> & Record<"low" | "high", string>) => (
  <>
    <input
      type="range"
      className="range-handle left-0"
      min={0}
      max={STEPS}
      value={STEPS - handles.down}
      aria-label="Lowest price"
      aria-valuetext={low}
      onChange={e =>
        setHandles({ ...handles, down: Math.max(STEPS - Number(e.target.value), MIN_GAP - handles.up, 0) })
      }
    />
    <input
      type="range"
      className="range-handle left-1/2"
      min={0}
      max={STEPS}
      value={handles.up}
      aria-label="Highest price"
      aria-valuetext={high}
      onChange={e => setHandles({ ...handles, up: Math.max(Number(e.target.value), MIN_GAP - handles.down, 0) })}
    />
  </>
);
