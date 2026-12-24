import { type Address, type Hex, encodeAbiParameters, parseAbiParameters, zeroAddress } from "viem";
import externalContracts from "~~/contracts/externalContracts";
import type { PoolName } from "~~/utils/fold/types";

const FOLD = externalContracts[1].FOLD.address;
export const PERMIT2 = externalContracts[1].Permit2.address;
export const ROUTER = externalContracts[1].UniversalRouter.address;

const shared = { currency1: FOLD, fee: 3000, tickSpacing: 60, hooks: zeroAddress } as const;
/** The two FOLD Uniswap v4 pools with real volume: 0.3% fee, no hooks. FOLD is always the second token. */
export const POOL_KEYS = {
  ETH: { ...shared, currency0: zeroAddress },
  USDC: { ...shared, currency0: externalContracts[1].USDC.address },
} as const satisfies Record<PoolName, unknown>;

export const COMMAND_SWAP = "0x10";
export const COMMAND_PERMIT_AND_SWAP = "0x0a10";

const swapParams = [
  {
    type: "tuple",
    components: [
      {
        type: "tuple",
        name: "poolKey",
        components: [
          { type: "address", name: "currency0" },
          { type: "address", name: "currency1" },
          { type: "uint24", name: "fee" },
          { type: "int24", name: "tickSpacing" },
          { type: "address", name: "hooks" },
        ],
      },
      { type: "bool", name: "zeroForOne" },
      { type: "uint128", name: "amountIn" },
      { type: "uint128", name: "amountOutMinimum" },
      { type: "bytes", name: "hookData" },
    ],
  },
] as const;

/** SWAP_EXACT_IN_SINGLE, then SETTLE_ALL (pay in), then TAKE_ALL (receive, reverts below the minimum). */
export const encodeSwap = (coin: PoolName, buy: boolean, amountIn: bigint, minOut: bigint): Hex => {
  const poolKey = POOL_KEYS[coin];
  const pair = parseAbiParameters("address, uint256");
  const [tokenIn, tokenOut]: Address[] = buy ? [poolKey.currency0, FOLD] : [FOLD, poolKey.currency0];
  return encodeAbiParameters(parseAbiParameters("bytes, bytes[]"), [
    "0x060c0f",
    [
      encodeAbiParameters(swapParams, [
        { poolKey, zeroForOne: buy, amountIn, amountOutMinimum: minOut, hookData: "0x" },
      ]),
      encodeAbiParameters(pair, [tokenIn, amountIn]),
      encodeAbiParameters(pair, [tokenOut, minOut]),
    ],
  ]);
};

const PermitDetails = [
  { name: "token", type: "address" },
  { name: "amount", type: "uint160" },
  { name: "expiration", type: "uint48" },
  { name: "nonce", type: "uint48" },
] as const;

/** One-time permission: this exact amount, this spender, gone at the deadline. */
export const permitTypedData = (
  amount: bigint,
  nonce: number,
  deadline: bigint,
  spender: Address = ROUTER,
  token: Address = FOLD,
) =>
  ({
    domain: { name: "Permit2", chainId: 1, verifyingContract: PERMIT2 },
    primaryType: "PermitSingle",
    types: {
      PermitSingle: [
        { name: "details", type: "PermitDetails" },
        { name: "spender", type: "address" },
        { name: "sigDeadline", type: "uint256" },
      ],
      PermitDetails,
    },
    message: {
      details: { token, amount, expiration: Number(deadline), nonce },
      spender,
      sigDeadline: deadline,
    },
  }) as const;

export const encodePermit = (message: ReturnType<typeof permitTypedData>["message"], signature: Hex): Hex =>
  encodeAbiParameters(
    [
      {
        type: "tuple",
        components: [
          { type: "tuple", name: "details", components: PermitDetails },
          { type: "address", name: "spender" },
          { type: "uint256", name: "sigDeadline" },
        ],
      },
      { type: "bytes" },
    ],
    [message, signature],
  );
