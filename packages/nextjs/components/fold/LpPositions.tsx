"use client";

import { ActionButton } from "./ActionButton";
import { RangeChart } from "./RangeChart";
import { useAccount } from "wagmi";
import { useLpPositions } from "~~/hooks/fold/useFold";
import type { useLiquidity } from "~~/hooks/fold/useLiquidity";
import { price, tinyUsd, tokens, usd } from "~~/utils/fold/format";
import { POOLS, amountsAt, foldUsdAt, poolUsd, tickToS, x96ToS } from "~~/utils/fold/liquidity";
import type { LpPosition, Pool } from "~~/utils/fold/types";

type Actions = ReturnType<typeof useLiquidity>;

/** The connected wallet's own positions. Shows nothing when there are none. */
export const LpPositions = ({ pools, actions }: { pools: Pool[]; actions: Actions }) => {
  const { address } = useAccount();
  const { data: positions, isError } = useLpPositions(address);

  if (address && isError) return <p className="text-down">Could not load your liquidity.</p>;
  if (!positions?.length) return null;
  return (
    <div className="card mt-6 border border-line bg-base-100 p-5 sm:p-6">
      <h3 className="m-0 text-lg font-semibold">Your liquidity</h3>
      <ul className="m-0 mt-2 list-none divide-y divide-line p-0">
        {positions.map(p => (
          <PositionRow key={p.id} p={p} pool={pools.find(x => x.name === p.pool)!} actions={actions} />
        ))}
      </ul>
    </div>
  );
};

const PositionRow = ({ p, pool, actions }: { p: LpPosition; pool: Pool; actions: Actions }) => {
  const { collect, remove, busy } = actions;
  const unit = 10 ** POOLS[p.pool].decimals;
  const s = x96ToS(p.sqrtPriceX96);
  const [lower, upper] = [tickToS(p.tickLower), tickToS(p.tickUpper)];
  const liquidity = Number(p.liquidity);
  const amounts = amountsAt(liquidity, s, lower, upper);
  const fees: [number, number] = [Number(p.feeQuote), Number(p.feeFold)];
  const count = ([quote, fold]: [number, number]) => [
    `${tokens(fold / 1e18)} FOLD`,
    `${tokens(quote / unit)} ${p.pool}`,
  ];
  const [foldCount, quoteCount] = count(amounts);

  // FOLD's price moves opposite to s, so the upper tick is the low price.
  const low = price(foldUsdAt(pool, upper));
  const high = price(foldUsdAt(pool, lower));
  const anyPrice = p.tickUpper - p.tickLower > 1_000_000;
  const status = s >= upper ? `Earns again above ${low}` : s < lower ? `Earns again below ${high}` : "Earning";
  const ends = anyPrice
    ? [
        { when: "FOLD drops", have: "More FOLD", why: `${p.pool} keeps turning into FOLD` },
        { when: "FOLD rises", have: `More ${p.pool}`, why: `FOLD keeps turning into ${p.pool}` },
      ]
    : [
        {
          when: `FOLD at ${low} or less`,
          have: `${tokens(amountsAt(liquidity, upper, lower, upper)[1] / 1e18)} FOLD`,
          why: `All your ${p.pool} is now FOLD`,
        },
        {
          when: `FOLD at ${high} or more`,
          have: `${tokens(amountsAt(liquidity, lower, lower, upper)[0] / unit)} ${p.pool}`,
          why: `All your FOLD is now ${p.pool}`,
        },
      ];

  return (
    <li className="py-5">
      <div className="flex flex-wrap items-start justify-between gap-x-8 gap-y-4">
        <div>
          <div className="text-sm text-muted">
            FOLD/{p.pool} <span className={status === "Earning" ? "text-up" : "text-down"}>{status}</span>
          </div>
          <div className="mt-0.5 text-2xl font-semibold tabular-nums">{usd(poolUsd(pool, amounts, 1))}</div>
          <div className="text-sm text-muted tabular-nums">
            <div>
              {usd(poolUsd(pool, [0, amounts[1]], 1))} in {foldCount}
            </div>
            <div>
              {usd(poolUsd(pool, [amounts[0], 0], 1))} in {quoteCount}
            </div>
          </div>
        </div>
        <div>
          <div className="text-sm text-muted">Fees to collect</div>
          <div className="mt-0.5 text-2xl font-semibold tabular-nums text-up">{tinyUsd(poolUsd(pool, fees, 1))}</div>
          {fees[0] + fees[1] > 0 && <div className="text-sm text-muted tabular-nums">{count(fees).join(" and ")}</div>}
        </div>
        <div className="flex gap-3">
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
      </div>
      <div className="mt-6">
        <RangeChart pool={pool} s={s} ticks={{ lower: p.tickLower, upper: p.tickUpper }} />
      </div>
      <div className="mt-5 grid gap-3 sm:grid-cols-2">
        {ends.map((e, i) => (
          <div key={e.when} className={i ? "sm:text-right" : ""}>
            <div className="text-sm text-muted tabular-nums">{e.when}</div>
            <div className="mt-1 text-xl font-semibold tabular-nums">{e.have}</div>
            <div className="text-sm text-muted">{e.why}</div>
          </div>
        ))}
      </div>
    </li>
  );
};
