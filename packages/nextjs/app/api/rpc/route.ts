import { overLimit } from "~~/utils/fold/limit";
import { originHeader, readUrls } from "~~/utils/fold/server";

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

/** A failed contract call is a real answer (3 or -32000). Any other error means the node let us down. */
const answered = (a: { error?: { code: number } }) => !a?.error || [3, -32000].includes(a.error.code);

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
  for (const url of readUrls()) {
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "content-type": "application/json", ...originHeader(url) },
        body: text,
        signal: AbortSignal.timeout(8_000),
        cache: "no-store",
      });
      const answer = await res.json();
      if (res.ok && [answer].flat().every(answered)) return Response.json(answer);
    } catch {
      // Down, slow or not JSON. Try the next one.
    }
  }
  return refuse("Could not reach Ethereum", 502);
}
