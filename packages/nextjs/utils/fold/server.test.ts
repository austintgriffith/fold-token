import { POST } from "../../app/api/rpc/route";
import { serverTransport } from "./server";
import { createPublicClient } from "viem";
import { mainnet } from "viem/chains";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

vi.mock("server-only", () => ({}));

type Answer = { result?: unknown; error?: { code: number; message: string } };
const calls: string[] = [];
const origins: (string | null)[] = [];
/** Answers each request as BuidlGuidl or Alchemy would. `null` means the node is down. */
const nodes = (buidlguidl: Answer | null, alchemy: Answer | null) =>
  vi.stubGlobal("fetch", async (url: string | URL, init: RequestInit) => {
    const name = String(url).includes("buidlguidl") ? "buidlguidl" : "alchemy";
    const { id, method } = JSON.parse(init.body as string);
    calls.push(`${name} ${method}`);
    origins.push(new Headers(init.headers).get("origin"));
    const answer = name === "buidlguidl" ? buidlguidl : alchemy;
    if (!answer) throw new TypeError("fetch failed");
    return Response.json({ jsonrpc: "2.0", id, ...answer });
  });
const ask = async () => {
  const req = new Request("http://localhost/api/rpc", {
    method: "POST",
    headers: { "sec-fetch-site": "same-origin" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "eth_blockNumber", params: [] }),
  });
  const res = await POST(req);
  return { status: res.status, ...(await res.json()) };
};
const client = () => createPublicClient({ chain: mainnet, transport: serverTransport({ retryCount: 0 }) });

beforeEach(() => {
  calls.length = 0;
  origins.length = 0;
  vi.stubEnv("RPC_URL", "");
  vi.stubEnv("VERCEL_PROJECT_PRODUCTION_URL", "");
  vi.stubEnv("ALCHEMY_API_KEY", "test");
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

test("reads use BuidlGuidl, event searches use Alchemy", async () => {
  nodes({ result: "0x10" }, { result: [] });
  expect(await client().getBlockNumber()).toBe(16n);
  await client().getLogs();
  expect(calls).toEqual(["buidlguidl eth_blockNumber", "alchemy eth_getLogs"]);
});

test("reads move to Alchemy when BuidlGuidl is down", async () => {
  nodes(null, { result: "0x11" });
  expect(await client().getBlockNumber()).toBe(17n);
  expect((await ask()).result).toBe("0x11");
});

test("the browser route also moves on after a node error, but not after a failed contract call", async () => {
  nodes({ error: { code: -32005, message: "limit" } }, { result: "0x12" });
  expect((await ask()).result).toBe("0x12");
  calls.length = 0;
  nodes({ error: { code: 3, message: "execution reverted" } }, { result: "0x12" });
  expect((await ask()).error.code).toBe(3);
  expect(calls).toHaveLength(1);
});

test("both down gives a clear error", async () => {
  nodes(null, null);
  expect(await ask()).toMatchObject({ status: 502, error: { message: "Could not reach Ethereum" } });
});

test("only BuidlGuidl is told which site is asking", async () => {
  vi.stubEnv("VERCEL_PROJECT_PRODUCTION_URL", "fold-token.vercel.app");
  nodes(null, { result: "0x13" });
  await client().getBlockNumber();
  await ask();
  expect(calls).toEqual(Array(2).fill(["buidlguidl eth_blockNumber", "alchemy eth_blockNumber"]).flat());
  expect(origins).toEqual(Array(2).fill(["https://fold-token.vercel.app", null]).flat());
});
