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

/** Like usd, but with enough decimals to read a tiny amount. */
export const tinyUsd = (n: number) =>
  n > 0 && n < 0.1
    ? `$${n.toLocaleString("en-US", { minimumSignificantDigits: 2, maximumSignificantDigits: 2 })}`
    : usd(n);

export const compactUsd = (n: number) =>
  n.toLocaleString("en-US", { style: "currency", currency: "USD", notation: "compact", maximumFractionDigits: 1 });

export const price = (n: number) => `$${n.toLocaleString("en-US", { maximumSignificantDigits: 4 })}`;

export const day = (seconds: number) =>
  new Date(seconds * 1000).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

export const wholeUsd = (n: number) => `$${Math.round(n).toLocaleString("en-US")}`;

export const percent = (n: number) => `${n < 0 ? "−" : "+"}${Math.abs(n * 100).toFixed(Math.abs(n) < 0.1 ? 1 : 0)}%`;

/** Token counts: whole above 1,000, four digits below. */
export const tokens = (n: number) =>
  n.toLocaleString("en-US", n >= 1000 ? { maximumFractionDigits: 0 } : { maximumSignificantDigits: 4 });

export const shortAddress = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;

export const compactFold = (wei: string) =>
  toNumber(wei).toLocaleString("en-US", { notation: "compact", maximumFractionDigits: 1 });
