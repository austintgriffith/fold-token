"use client";

import { ActionButton } from "./ActionButton";
import { formatEther, parseEther } from "viem";
import { useAccount, useBalance } from "wagmi";
import { ETH_GAS_RESERVE, type useLiquidity } from "~~/hooks/fold/useLiquidity";
import { useScaffoldReadContract } from "~~/hooks/scaffold-eth";
import { toNumber, tokens, fold as wholeFold, wholeUsd } from "~~/utils/fold/format";
import { type Moves, type Target, planAdd } from "~~/utils/fold/liquidity";
import type { Pool } from "~~/utils/fold/types";

export type Amount = { token: "USD" | "FOLD" | "QUOTE"; text: string };
type Props = {
  pool: Pool;
  s: number;
  moves: Moves;
  amount: Amount;
  setAmount: (a: Amount) => void;
  presets: number[];
  fold: number;
  quote: number;
  dollars: number;
  actions: ReturnType<typeof useLiquidity>;
};

const toWei = (text: string) => (text && text !== "." ? parseEther(text) : 0n);

export const LiquidityForm = (props: Props) => {
  const { pool, s, moves, amount, setAmount, presets, fold, quote, dollars, actions } = props;
  const { address } = useAccount();
  const { approve, add, busy, approved } = actions;
  const { data: ethBalance } = useBalance({ address, chainId: 1, query: { refetchInterval: 12_000 } });
  const { data } = useScaffoldReadContract({
    contractName: "FOLD",
    functionName: "transferableBalanceOf",
    args: [address],
    query: { enabled: !!address },
  });
  const freeFold = data as bigint | undefined;
  const isEth = pool.name === "ETH";

  // Typed amounts go in exactly. Dollar amounts are turned into whichever token the range needs.
  const target: Target =
    amount.token === "FOLD"
      ? { token: "FOLD", amount: toWei(amount.text) }
      : amount.token === "QUOTE"
        ? { token: "ETH", amount: toWei(amount.text) }
        : fold
          ? { token: "FOLD", amount: parseEther(fold.toFixed(6)) }
          : { token: "ETH", amount: parseEther(quote.toFixed(12)) };
  const plan = isEth && target.amount ? planAdd(target, freeFold ?? 0n, s, moves) : undefined;
  const ready = !!plan && freeFold !== undefined && approved !== undefined && !!ethBalance;
  const shortFold = ready && plan.fold > freeFold;
  const shortEth = ready && plan.ethMax > 0n && plan.ethMax + ETH_GAS_RESERVE > ethBalance.value;
  const needsApproval = ready && approved < plan.foldMax;
  const busyHere = busy && !/^(collect|remove)-/.test(busy) ? busy : undefined;

  const label = !target.amount
    ? "Enter an amount"
    : isEth && !plan
      ? "Try a wider range"
      : !ready
        ? "Getting price…"
        : shortFold
          ? "Not enough free FOLD"
          : shortEth
            ? "Not enough ETH"
            : needsApproval
              ? "Approve FOLD"
              : "Add liquidity";

  const field = (token: "FOLD" | "QUOTE", symbol: string, value: number, needed: boolean, free?: React.ReactNode) => (
    <div className={`py-4 ${needed ? "" : "opacity-40"}`}>
      <div className="flex items-baseline gap-3">
        <input
          className="w-full min-w-0 bg-transparent text-3xl font-semibold tabular-nums outline-none"
          inputMode="decimal"
          autoComplete="off"
          aria-label={`${symbol} to add`}
          value={amount.token === token ? amount.text : tokens(value)}
          disabled={!!busy || !needed}
          onFocus={e => e.target.select()}
          onChange={e => {
            const text = e.target.value.replace(/,/g, "");
            const places = token === "QUOTE" && !isEth ? 6 : 18;
            if (new RegExp(`^\\d*\\.?\\d{0,${places}}$`).test(text)) setAmount({ token, text });
          }}
        />
        <span className="text-lg font-semibold">{symbol}</span>
      </div>
      <div className="mt-1 h-5 text-sm text-muted tabular-nums">{free}</div>
    </div>
  );

  return (
    <div className="card h-fit border border-line bg-base-100 p-5">
      <div className="grid grid-cols-3 gap-2">
        {presets.map(p => (
          <button
            key={p}
            className={`btn btn-sm ${amount.token === "USD" && Number(amount.text) === p ? "btn-neutral" : "btn-soft"}`}
            disabled={!!busy}
            onClick={() => setAmount({ token: "USD", text: String(p) })}
          >
            {wholeUsd(p)}
          </button>
        ))}
      </div>
      <div className="mt-2 divide-y divide-line">
        {field(
          "FOLD",
          "FOLD",
          fold,
          moves.up > 0,
          freeFold !== undefined && (
            <button
              className="link link-hover"
              disabled={!!busy || !moves.up}
              onClick={() => setAmount({ token: "FOLD", text: formatEther(freeFold) })}
            >
              Use all {wholeFold(freeFold)} free
            </button>
          ),
        )}
        {field(
          "QUOTE",
          pool.name,
          quote,
          moves.down > 0,
          isEth && ethBalance && `${tokens(toNumber(ethBalance.value))} free`,
        )}
        <div className="flex justify-between py-4 text-sm">
          <span className="text-muted">Total</span>
          <span className="font-semibold tabular-nums">{wholeUsd(dollars)}</span>
        </div>
      </div>
      {isEth ? (
        <>
          <ActionButton
            className="btn-primary btn-lg w-full"
            busy={busyHere}
            disabled={!ready || shortFold || shortEth || !!busy}
            onClick={async () => {
              if (!ready) return;
              if (needsApproval) await approve(plan.foldMax);
              else await add(plan);
            }}
          >
            {label}
          </ActionButton>
          {ready && !shortEth && !shortFold && (
            <p className="mb-0 mt-3 text-sm text-muted">
              Spends at most{" "}
              {[
                plan.foldMax && `${tokens(toNumber(plan.foldMax))} FOLD`,
                plan.ethMax && `${tokens(toNumber(plan.ethMax))} ETH`,
              ]
                .filter(Boolean)
                .join(" and ")}
              .
            </p>
          )}
        </>
      ) : (
        <a
          className="btn btn-primary btn-lg w-full"
          href={`https://app.uniswap.org/explore/pools/ethereum/${pool.id}`}
          target="_blank"
          rel="noreferrer"
        >
          Add on Uniswap
        </a>
      )}
    </div>
  );
};
