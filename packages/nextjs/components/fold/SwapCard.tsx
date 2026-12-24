"use client";

import { useState } from "react";
import { ActionButton } from "./ActionButton";
import { formatEther, formatUnits, parseEther, parseUnits } from "viem";
import { useAccount, useBalance } from "wagmi";
import { useMarket } from "~~/hooks/fold/useFold";
import { useSwap } from "~~/hooks/fold/useSwap";
import { useScaffoldReadContract } from "~~/hooks/scaffold-eth";
import { fold, toNumber, usd } from "~~/utils/fold/format";
import type { PoolName } from "~~/utils/fold/types";

const GAS_RESERVE = parseEther("0.003");
const COINS: Record<PoolName, { decimals: number; presets: string[] }> = {
  ETH: { decimals: 18, presets: ["0.05", "0.1", "0.5", "1"] },
  USDC: { decimals: 6, presets: ["100", "500", "1000", "5000"] },
};
const parse = (s: string, decimals: number) => {
  try {
    return /^\d*\.?\d*$/.test(s) && s && s !== "." ? parseUnits(s, decimals) : 0n;
  } catch {
    return 0n;
  }
};
const eth = (wei: bigint) => toNumber(wei).toLocaleString("en-US", { maximumSignificantDigits: 5 });
// Rounds down, so we never show more than there is.
const usdc = (units: bigint) =>
  Number(formatUnits(units / 10_000n, 2)).toLocaleString("en-US", { minimumFractionDigits: 2 });

export const SwapCard = () => {
  const [buy, setBuy] = useState(true);
  const [coin, setCoin] = useState<PoolName>("ETH");
  const [input, setInput] = useState("");
  const [slippage, setSlippage] = useState(1);
  const { address } = useAccount();
  const { data: market } = useMarket("1W");
  const { data: ethBalance } = useBalance({ address, chainId: 1, query: { refetchInterval: 12_000 } });
  const { data: usdcBalance } = useScaffoldReadContract({
    contractName: "USDC",
    functionName: "balanceOf",
    args: [address],
    query: { enabled: !!address },
  });
  const { data: sellable } = useScaffoldReadContract({
    contractName: "FOLD",
    functionName: "transferableBalanceOf",
    args: [address],
    query: { enabled: !!address },
  });

  const { decimals, presets } = COINS[coin];
  const inDecimals = buy ? decimals : 18;
  const show = coin === "ETH" ? eth : usdc;
  const amountIn = parse(input, inDecimals);
  const { amountOut, impact, quoteFailed, needsApproval, allowanceLoading, busy, approve, swap } = useSwap(
    coin,
    buy,
    amountIn,
  );

  const ethFree = ethBalance && (ethBalance.value > GAS_RESERVE ? ethBalance.value - GAS_RESERVE : 0n);
  const max = (buy ? (coin === "ETH" ? ethFree : usdcBalance) : sellable) as bigint | undefined;
  const tooMuch = !!address && max !== undefined && amountIn > max;
  const value = (units: bigint | undefined, isCoin: boolean) => {
    const p = !isCoin ? market?.price : coin === "ETH" ? market?.ethPrice : 1;
    if (!units) return "";
    return p ? usd(Number(formatUnits(units, isCoin ? decimals : 18)) * p) : "No price";
  };
  const flip = (next: boolean) => {
    setBuy(next);
    setInput("");
  };

  const label = !amountIn
    ? "Enter an amount"
    : tooMuch
      ? buy
        ? `Not enough ${coin}`
        : "More than you can sell"
      : quoteFailed
        ? "No quote for this amount"
        : !amountOut || allowanceLoading
          ? "Getting price…"
          : needsApproval
            ? `Approve ${buy ? coin : "FOLD"}`
            : buy
              ? "Buy FOLD"
              : "Sell FOLD";

  return (
    <section className="card h-fit border border-line bg-base-100 p-5" aria-label="Trade FOLD">
      <div role="tablist" className="grid grid-cols-2 gap-1 rounded-field bg-base-200 p-1">
        {[true, false].map(b => (
          <button
            key={String(b)}
            role="tab"
            aria-selected={buy === b}
            disabled={!!busy}
            onClick={() => flip(b)}
            className={`btn btn-sm border-0 ${buy === b ? "bg-base-100 shadow-sm" : "btn-ghost text-muted"}`}
          >
            {b ? "Buy" : "Sell"}
          </button>
        ))}
      </div>

      <div className="mt-4 flex items-center gap-1 text-sm" role="group" aria-label={buy ? "Pay with" : "Get"}>
        <span className="mr-1 text-muted">{buy ? "Pay with" : "Get"}</span>
        {(Object.keys(COINS) as PoolName[]).map(c => (
          <button
            key={c}
            aria-pressed={coin === c}
            disabled={!!busy}
            onClick={() => {
              setCoin(c);
              if (buy) setInput("");
            }}
            className={`btn btn-xs ${coin === c ? "btn-neutral" : "btn-ghost"}`}
          >
            {c}
          </button>
        ))}
      </div>

      <label className="mt-4 block">
        <span className="flex justify-between text-sm text-muted">
          <span>You pay</span>
          {address && max !== undefined && (
            <span className="tabular-nums">{buy ? `${show(max)} ${coin} free` : `${fold(max)} FOLD you can sell`}</span>
          )}
        </span>
        <span className="mt-1 flex items-baseline gap-3">
          <input
            className="w-full min-w-0 bg-transparent text-4xl font-semibold tabular-nums outline-none placeholder:text-muted/50"
            inputMode="decimal"
            placeholder="0"
            autoComplete="off"
            value={input}
            disabled={!!busy}
            onChange={e => {
              const v = e.target.value.replace(/,/g, "");
              if (new RegExp(`^\\d*\\.?\\d{0,${inDecimals}}$`).test(v)) setInput(v);
            }}
          />
          <span className="text-lg font-semibold">{buy ? coin : "FOLD"}</span>
        </span>
      </label>
      <div className="mt-1 h-5 text-sm text-muted tabular-nums">{value(amountIn, buy)}</div>

      <div className="mt-3 grid grid-cols-4 gap-2">
        {buy
          ? presets.map(v => (
              <button key={v} className="btn btn-sm btn-soft" disabled={!!busy} onClick={() => setInput(v)}>
                {Number(v).toLocaleString("en-US")}
              </button>
            ))
          : [25n, 50n, 75n, 100n].map(p => (
              <button
                key={String(p)}
                className="btn btn-sm btn-soft"
                disabled={!max || !!busy}
                onClick={() => max && setInput(formatEther((max * p) / 100n))}
              >
                {p === 100n ? "Max" : `${p}%`}
              </button>
            ))}
      </div>

      <div className="mt-5 border-t border-line pt-4">
        <div className="text-sm text-muted">You get about</div>
        <div className="mt-1 flex items-baseline justify-between gap-3">
          <span className="truncate text-3xl font-semibold tabular-nums">
            {amountOut ? (buy ? fold(amountOut) : show(amountOut)) : "0"}
          </span>
          <span className="text-lg font-semibold">{buy ? "FOLD" : coin}</span>
        </div>
        <div className="mt-1 h-5 text-sm text-muted tabular-nums">{value(amountOut, !buy)}</div>
      </div>

      <dl className="my-4 grid gap-2 text-sm">
        <div className="flex items-center justify-between">
          <dt className="text-muted">Max slippage</dt>
          <dd className="m-0 flex gap-1">
            {[0.5, 1, 3].map(s => (
              <button
                key={s}
                aria-pressed={slippage === s}
                disabled={!!busy}
                onClick={() => setSlippage(s)}
                className={`btn btn-xs ${slippage === s ? "btn-neutral" : "btn-ghost"}`}
              >
                {s}%
              </button>
            ))}
          </dd>
        </div>
        {!!amountOut && (
          <>
            <div className="flex justify-between">
              <dt className="text-muted">Price impact</dt>
              <dd className={`m-0 tabular-nums ${impact > 0.05 ? "font-semibold text-down" : ""}`}>
                {impact < 0.0005 ? "<0.1%" : `${(impact * 100).toFixed(1)}%`}
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-muted">You get at least</dt>
              <dd className="m-0 tabular-nums">
                {(() => {
                  const min = (amountOut * BigInt(Math.round((100 - slippage) * 100))) / 10_000n;
                  return buy ? `${fold(min)} FOLD` : `${show(min)} ${coin}`;
                })()}
              </dd>
            </div>
          </>
        )}
      </dl>

      <ActionButton
        className="btn-primary btn-lg w-full"
        busy={busy}
        disabled={!amountIn || tooMuch || !amountOut || allowanceLoading}
        onClick={async () => {
          if (needsApproval) await approve();
          else if (await swap(slippage)) setInput("");
        }}
      >
        {label}
      </ActionButton>
    </section>
  );
};
