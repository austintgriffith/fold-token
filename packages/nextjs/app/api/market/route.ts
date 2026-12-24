import externalContracts from "~~/contracts/externalContracts";
import type { Candle, Market, Range } from "~~/utils/fold/types";

const POOL =
  "https://api.geckoterminal.com/api/v2/networks/eth/pools/0x909e4a022a7505d44b19b36fe76ee18567379ee4c9697438acde2e159c006c32";
const TOKEN = `https://api.geckoterminal.com/api/v2/networks/eth/tokens/${externalContracts[1].FOLD.address}`;
const RANGES: Record<Range, string> = {
  "1D": "minute?aggregate=15&limit=96",
  "1W": "hour?aggregate=1&limit=168",
  "1M": "hour?aggregate=4&limit=180",
  ALL: "day?aggregate=1&limit=365",
};

const get = async (url: string) => {
  const res = await fetch(url, { next: { revalidate: 60 }, signal: AbortSignal.timeout(8_000) });
  if (!res.ok) throw new Error(`GeckoTerminal ${res.status}`);
  return (await res.json()).data.attributes;
};

export async function GET(req: Request) {
  const range = (new URL(req.url).searchParams.get("range") ?? "1W") as Range;
  if (!Object.hasOwn(RANGES, range)) return Response.json({ error: "Unknown range" }, { status: 400 });
  try {
    const [pool, chart, token] = await Promise.all([
      get(POOL),
      get(`${POOL}/ohlcv/${RANGES[range]}&token=base`),
      // Only the market cap comes from here, so the page still works without it.
      get(TOKEN).catch(() => undefined),
    ]);
    const candles: Candle[] = chart.ohlcv_list
      .map(([time, open, high, low, close, volume]: number[]) => ({ time, open, high, low, close, volume }))
      .sort((a: Candle, b: Candle) => a.time - b.time);
    const market: Market = {
      price: Number(pool.base_token_price_usd),
      ethPrice: Number(pool.quote_token_price_usd),
      change24h: Number(pool.price_change_percentage.h24),
      volume24h: Number(pool.volume_usd.h24),
      liquidity: Number(pool.reserve_in_usd),
      marketCap: Number(token?.market_cap_usd) || undefined,
      candles,
    };
    return Response.json(market, { headers: { "cache-control": "public, s-maxage=30, stale-while-revalidate=300" } });
  } catch (e) {
    console.error(e);
    return Response.json({ error: "Price data is unavailable right now." }, { status: 502 });
  }
}
