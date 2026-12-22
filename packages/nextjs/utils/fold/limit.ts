import "server-only";

const MINUTE = 60_000;
const seen = new Map<string, { count: number; resetAt: number }>();

/**
 * True once a visitor passes `max` in a minute. Counted in memory, so each server instance counts on its own.
 * It stops one noisy client, not a spread-out attack.
 */
export const overLimit = (req: Request, bucket: string, max: number, cost = 1) => {
  const now = Date.now();
  if (seen.size > 5_000) for (const [k, v] of seen) if (v.resetAt < now) seen.delete(k);
  // Vercel sets this header itself, so visitors can't fake it there.
  const key = `${bucket}:${req.headers.get("x-real-ip") ?? "local"}`;
  let entry = seen.get(key);
  if (!entry || entry.resetAt < now) seen.set(key, (entry = { count: 0, resetAt: now + MINUTE }));
  entry.count += cost;
  return entry.count > max;
};

export const tooMany = () =>
  Response.json(
    { error: "Too many requests. Try again in a minute." },
    { status: 429, headers: { "retry-after": "60" } },
  );

/** Any query string would skip the shared cache and redo the whole read. These routes take none. */
export const refuseQuery = (req: Request) =>
  new URL(req.url).search ? Response.json({ error: "No parameters allowed" }, { status: 400 }) : undefined;
