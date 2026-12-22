import { overLimit } from "~~/utils/fold/limit";
import { serverRpcUrl } from "~~/utils/fold/server";

// Lets the browser read Ethereum without seeing the RPC key. Only what this app needs, only from this site.
const ALLOWED = new Set([
  "eth_blockNumber",
  "eth_call",
  "eth_chainId",
  "eth_estimateGas",
  "eth_feeHistory",
  "eth_gasPrice",
  "eth_getBalance",
  "eth_getBlockByNumber",
  "eth_getCode",
  "eth_getTransactionByHash",
  "eth_getTransactionCount",
  "eth_getTransactionReceipt",
  "eth_maxPriorityFeePerGas",
]);
const refuse = (message: string, status: number) =>
  Response.json({ jsonrpc: "2.0", id: null, error: { code: -32601, message } }, { status });

export async function POST(req: Request) {
  const site = req.headers.get("sec-fetch-site");
  if (site !== "same-origin") return refuse("Not allowed", 403);
  const text = await req.text();
  if (text.length > 200_000) return refuse("Request too large", 413);
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return refuse("Bad JSON", 400);
  }
  const calls = Array.isArray(body) ? body : [body];
  if (!calls.length || calls.length > 25 || !calls.every(c => ALLOWED.has(c?.method)))
    return refuse("Method not allowed", 403);
  if (overLimit(req, "rpc", 3_000, calls.length)) return refuse("Too many requests", 429);
  try {
    const res = await fetch(serverRpcUrl(), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: text,
      signal: AbortSignal.timeout(15_000),
      cache: "no-store",
    });
    return new Response(await res.text(), { status: res.status, headers: { "content-type": "application/json" } });
  } catch {
    return refuse("Could not reach Ethereum", 502);
  }
}
