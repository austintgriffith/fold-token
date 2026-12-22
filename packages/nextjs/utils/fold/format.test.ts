import { tinyUsd } from "./format";
import { moveAt, placeOf } from "./scale";
import { expect, test } from "vitest";

test("only tiny amounts get extra decimals", () => {
  expect([0, 0.00000123, 0.00374, 0.05, 0.12, 14.637, 1234.56].map(tinyUsd)).toEqual([
    "$0.00",
    "$0.0000012",
    "$0.0037",
    "$0.050",
    "$0.12",
    "$14.64",
    "$1,235",
  ]);
});

test("a set range lands where its handles would", () => {
  for (const u of [0, 0.1, 0.5, 1]) {
    expect(placeOf(moveAt(u))).toBeCloseTo(50 + 50 * u);
    expect(placeOf(-moveAt(u))).toBeCloseTo(50 - 50 * u);
  }
  expect(placeOf(100)).toBe(100);
  expect(placeOf(-100)).toBe(0);
});
