import { formatEther } from "viem";

export const toNumber = (wei: bigint | string) => Number(formatEther(BigInt(wei)));

/** Rounds down, so we never show more FOLD than can be sold. */
export const fold = (wei: bigint | string) => {
  const n = toNumber(wei);
  if (n > 0 && n < 1) return "<1";
  // The tiny nudge keeps 99,999.99999999999 from reading as 99,999.
  return Math.floor(n + 1e-6).toLocaleString("en-US");
};

export const usd = (n: number) =>
  n > 0 && n < 0.01
    ? "<$0.01"
    : n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: n >= 1000 ? 0 : 2 });

export const compactUsd = (n: number) =>
  n.toLocaleString("en-US", { style: "currency", currency: "USD", notation: "compact", maximumFractionDigits: 1 });

export const price = (n: number) => `$${n.toLocaleString("en-US", { maximumSignificantDigits: 4 })}`;

export const day = (seconds: number) =>
  new Date(seconds * 1000).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
