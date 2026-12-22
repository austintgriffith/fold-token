"use client";

import { useMemo, useState } from "react";
import { compactUsd, price } from "~~/utils/fold/format";
import { amountsAt, foldUsdAt, poolUsd, tickToS } from "~~/utils/fold/liquidity";
import type { Pool } from "~~/utils/fold/types";

const BARS = 48;
const REACH = 3;

/** Dollars of liquidity at each FOLD price. The chosen range is lit. */
export const DepthChart = ({ pool, s, range }: { pool: Pool; s: number; range: { lower: number; upper: number } }) => {
  const [hover, setHover] = useState<number>();
  const usdAt = (x: number) => foldUsdAt(pool, x);
  const bars = useMemo(
    () =>
      Array.from({ length: BARS }, (_, i) => {
        // Bar 0 is the lowest FOLD price, which is the highest s.
        const edge = (k: number) => s * Math.sqrt(REACH) ** (1 - (2 * k) / BARS);
        const [sHigh, sLow] = [edge(i), edge(i + 1)];
        let usd = 0;
        for (const d of pool.depth) {
          const a = Math.max(tickToS(d.from), sLow);
          const b = Math.min(tickToS(d.to), sHigh);
          if (a < b) usd += poolUsd(pool, amountsAt(d.liquidity, s, a, b), 1);
        }
        return { usd, sLow, sHigh };
      }),
    [pool, s],
  );
  const max = Math.max(...bars.map(b => b.usd), 1);
  const [low, high] = [tickToS(range.lower), tickToS(range.upper)];
  const h = hover === undefined ? undefined : bars[hover];

  return (
    <div>
      <div className="flex h-5 justify-between gap-4 text-sm text-muted">
        <span>Where the money sits, by FOLD price</span>
        {h && (
          <span className="text-right tabular-nums">
            {compactUsd(h.usd)} from {price(usdAt(h.sHigh))} to {price(usdAt(h.sLow))}
          </span>
        )}
      </div>
      <div
        className="relative mt-3 flex h-36 items-end gap-0.5 border-b border-line"
        role="img"
        aria-label={`Liquidity by price, from ${price(usdAt(bars[0].sHigh))} to ${price(usdAt(bars[BARS - 1].sLow))}`}
        onPointerLeave={() => setHover(undefined)}
      >
        {bars.map((b, i) => {
          const middle = Math.sqrt(b.sLow * b.sHigh);
          const lit = middle >= low && middle <= high;
          return (
            <div key={i} className="flex h-full flex-1 items-end" onPointerEnter={() => setHover(i)}>
              <div
                className={`w-full rounded-t-[3px] transition-colors ${lit ? "bg-primary" : "bg-muted/35"} ${hover === i ? "opacity-70" : ""}`}
                style={{ height: b.usd ? `${Math.max((b.usd / max) * 100, 1)}%` : 0 }}
              />
            </div>
          );
        })}
        <div className="pointer-events-none absolute inset-y-0 left-1/2 border-l border-dashed border-base-content" />
      </div>
      <div className="mt-1.5 grid grid-cols-3 text-xs text-muted tabular-nums">
        <span>{price(usdAt(bars[0].sHigh))}</span>
        <span className="text-center text-base-content">{price(pool.foldUsd[1])} now</span>
        <span className="text-right">{price(usdAt(bars[BARS - 1].sLow))}</span>
      </div>
    </div>
  );
};
