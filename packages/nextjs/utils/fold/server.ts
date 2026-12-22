import "server-only";

/** Private RPC. Never sent to the browser. RPC_URL points at a fork or your own node; otherwise Alchemy. */
export const serverRpcUrl = () => {
  if (process.env.RPC_URL) return process.env.RPC_URL;
  if (process.env.ALCHEMY_API_KEY) return `https://eth-mainnet.g.alchemy.com/v2/${process.env.ALCHEMY_API_KEY}`;
  throw new Error("Set ALCHEMY_API_KEY or RPC_URL");
};
