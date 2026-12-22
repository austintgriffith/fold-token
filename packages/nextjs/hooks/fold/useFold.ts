import { keepPreviousData, useQuery } from "@tanstack/react-query";
import type { Market, Position, Range } from "~~/utils/fold/types";

const getJson = async (url: string) => {
  const res = await fetch(url);
  const data = await res.json().catch(() => ({ error: "Something broke. Try again." }));
  if (!res.ok) throw new Error(data.error);
  return data;
};

export const useMarket = (range: Range) =>
  useQuery<Market>({
    queryKey: ["market", range],
    queryFn: () => getJson(`/api/market?range=${range}`),
    refetchInterval: 60_000,
    placeholderData: keepPreviousData,
  });

export const usePosition = (address?: string) =>
  useQuery<Position>({
    queryKey: ["position", address?.toLowerCase()],
    queryFn: () => getJson(`/api/position?address=${address}`),
    enabled: !!address,
    refetchInterval: 60_000,
  });
