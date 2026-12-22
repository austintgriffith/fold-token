import { keepPreviousData, useQuery } from "@tanstack/react-query";
import type { LpPosition, Market, Network, Operator, Pool, Position, Range } from "~~/utils/fold/types";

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

export const usePools = () =>
  useQuery<Pool[]>({
    queryKey: ["pools"],
    queryFn: () => getJson("/api/pools"),
    staleTime: 600_000,
    refetchInterval: 1_800_000,
  });

export const useLpPositions = (address?: string) =>
  useQuery<LpPosition[]>({
    queryKey: ["liquidity", address?.toLowerCase()],
    queryFn: () => getJson(`/api/liquidity?address=${address}`),
    enabled: !!address,
    refetchInterval: 60_000,
  });

export const useNetwork = () =>
  useQuery<Network>({ queryKey: ["network"], queryFn: () => getJson("/api/network"), refetchInterval: 300_000 });

export const useOperator = (address?: string) =>
  useQuery<Operator>({
    queryKey: ["operator", address?.toLowerCase()],
    queryFn: () => getJson(`/api/operator?address=${address}`),
    enabled: !!address,
    refetchInterval: 60_000,
  });
