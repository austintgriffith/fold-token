import { searchBlocks } from "./logs";
import { expect, test } from "vitest";

const node = (limit: bigint) => {
  let calls = 0;
  const search = async (from: bigint, to: bigint) => {
    calls++;
    if (to - from + 1n > limit) throw new Error("Details: Log response size exceeded.");
    return Array.from({ length: Number(to - from + 1n) }, (_, i) => from + BigInt(i));
  };
  return { search, calls: () => calls };
};

test("a range that is too big is split, with nothing lost, repeated or out of order", async () => {
  const { search } = node(7n);
  expect(await searchBlocks(search, 100n, 199n)).toEqual(Array.from({ length: 100 }, (_, i) => 100n + BigInt(i)));
});

test("other errors, and one block that is too big, are not retried forever", async () => {
  await expect(searchBlocks(async () => Promise.reject(new Error("timeout")), 1n, 100n)).rejects.toThrow("timeout");
  const { search, calls } = node(0n);
  await expect(searchBlocks(search, 5n, 5n)).rejects.toThrow("size exceeded");
  expect(calls()).toBe(1);
});
