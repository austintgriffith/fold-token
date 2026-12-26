import "server-only";
import { type HttpTransportConfig, type Transport, createTransport, fallback, http } from "viem";

const BUIDLGUIDL = "https://mainnet.rpc.buidlguidl.com";

/** RPC_URL points at a fork or your own node, and then serves everything. */
const urls = () => {
  if (process.env.RPC_URL) return { reads: [process.env.RPC_URL], logs: process.env.RPC_URL };
  if (!process.env.ALCHEMY_API_KEY) throw new Error("Set ALCHEMY_API_KEY or RPC_URL");
  const alchemy = `https://eth-mainnet.g.alchemy.com/v2/${process.env.ALCHEMY_API_KEY}`;
  return { reads: [BUIDLGUIDL, alchemy], logs: alchemy };
};

/** Where to send reads, in the order to try them. Never sent to the browser. */
export const readUrls = () => urls().reads;

/** Tells BuidlGuidl which site is asking. Without it, a server gets a much lower hourly limit. */
export const originHeader = (url: string): Record<string, string> => {
  const host = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  return url === BUIDLGUIDL && host ? { origin: `https://${host}` } : {};
};

/** BuidlGuidl for reads, with Alchemy as backup. Event searches go to Alchemy: BuidlGuidl allows 10,000 blocks at a time. */
export const serverTransport = (config: HttpTransportConfig): Transport => {
  const { reads, logs } = urls();
  return params => {
    const read = fallback(
      // No retries on BuidlGuidl: when it is busy, Alchemy answers sooner.
      reads.map((url, i) =>
        http(
          url,
          i < reads.length - 1 ? { ...config, retryCount: 0, fetchOptions: { headers: originHeader(url) } } : config,
        ),
      ),
      { retryCount: 0 },
    )(params);
    const search = http(logs, config)(params);
    return createTransport({
      key: "server",
      name: "Server",
      type: "server",
      retryCount: 0,
      request: (args => (args.method === "eth_getLogs" ? search : read).request(args)) as typeof read.request,
    });
  };
};
