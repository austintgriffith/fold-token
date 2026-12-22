"use client";

import { ActionButton } from "./ActionButton";
import { formatUnits } from "viem";
import { useAccount } from "wagmi";
import { useLpPositions } from "~~/hooks/fold/useFold";
import type { useLiquidity } from "~~/hooks/fold/useLiquidity";
import { price, usd } from "~~/utils/fold/format";
import { POOLS, amountsAt, foldUsdAt, poolUsd, tickToS, x96ToS } from "~~/utils/fold/liquidity";
import type { Pool } from "~~/utils/fold/types";

const show = (n: number) =>
  n.toLocaleString("en-US", n >= 1000 ? { maximumFractionDigits: 0 } : { maximumSignificantDigits: 4 });

/** The connected wallet's own positions. Shows nothing when there are none. */
export const LpPositions = ({ pools, actions }: { pools: Pool[]; actions: ReturnType<typeof useLiquidity> }) => {
  const { address } = useAccount();
  const { data: positions, isError } = useLpPositions(address);
  const { collect, remove, busy } = actions;

  if (address && isError) return <p className="text-down">Could not load your liquidity.</p>;
  if (!positions?.length) return null;
  return (
    <div className="card mt-6 border border-line bg-base-100 p-5">
      <h3 className="m-0 text-lg font-semibold">Your liquidity</h3>
      <ul className="m-0 mt-2 list-none divide-y divide-line p-0">
        {positions.map(p => {
          const pool = pools.find(x => x.name === p.pool)!;
          const s = x96ToS(p.sqrtPriceX96);
          const [lower, upper] = [tickToS(p.tickLower), tickToS(p.tickUpper)];
          const amounts = amountsAt(Number(p.liquidity), s, lower, upper);
          const fees: [number, number] = [Number(p.feeQuote), Number(p.feeFold)];
          const earning = s >= lower && s < upper;
          const at = (x: number) => price(foldUsdAt(pool, x));
          const anyPrice = p.tickUpper - p.tickLower > 1_000_000;
          return (
            <li key={p.id} className="flex flex-wrap items-center justify-between gap-4 py-4">
              <div>
                <div className="font-semibold tabular-nums">
                  {usd(poolUsd(pool, amounts, 1))} in FOLD/{p.pool}
                </div>
                <div className="text-sm text-muted tabular-nums">
                  {show(amounts[1] / 1e18)} FOLD and{" "}
                  {show(Number(formatUnits(BigInt(Math.floor(amounts[0])), POOLS[p.pool].decimals)))} {p.pool}
                </div>
                <div className="text-sm text-muted tabular-nums">
                  {anyPrice ? "Any price" : `${at(upper)} to ${at(lower)}`},{" "}
                  {earning ? "earning now" : "not earning, price is outside your range"}
                </div>
              </div>
              <div className="flex items-center gap-3">
                <div className="text-right text-sm">
                  <div className="text-muted">Fees to collect</div>
                  <div className="font-semibold tabular-nums text-up">{usd(poolUsd(pool, fees, 1))}</div>
                </div>
                <ActionButton
                  className="btn-primary btn-sm"
                  busy={busy === `collect-${p.id}` ? "Collecting…" : undefined}
                  disabled={!!busy || fees[0] + fees[1] === 0}
                  onClick={() => collect(p)}
                >
                  Collect
                </ActionButton>
                <ActionButton
                  className="btn-soft btn-sm"
                  busy={busy === `remove-${p.id}` ? "Removing…" : undefined}
                  disabled={!!busy}
                  onClick={() => remove(p)}
                >
                  Remove all
                </ActionButton>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
};
