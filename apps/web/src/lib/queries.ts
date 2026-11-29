"use client";

import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import type { Address } from "@solana/kit";
import {
  fetchOrganization,
  fetchPlatformConfig,
  fetchTokenBalance,
  findAssociatedTokenAddress,
  findOrganizationsByAuthority,
  findStreamsByEmployee,
  findStreamsByOrganization,
  findTranchesByStream,
  fetchStream,
} from "@payday/sdk";
import { fetchChainTime, rpc, usdcMint } from "./solana";

const REFRESH_MS = 15_000;

export const usePlatform = () =>
  useQuery({ queryKey: ["platform"], queryFn: () => fetchPlatformConfig(rpc), staleTime: 60_000 });

export const useOrganizations = (authority: Address | undefined) =>
  useQuery({
    queryKey: ["organizations", authority],
    queryFn: () => findOrganizationsByAuthority(rpc, authority as Address),
    enabled: !!authority,
  });

export const useOrganization = (address: Address | undefined) =>
  useQuery({
    queryKey: ["organization", address],
    queryFn: () => fetchOrganization(rpc, address as Address),
    enabled: !!address,
    refetchInterval: REFRESH_MS,
  });

export const useOrganizationStreams = (organization: Address | undefined) =>
  useQuery({
    queryKey: ["streams", "organization", organization],
    queryFn: async () =>
      (await findStreamsByOrganization(rpc, organization as Address)).sort((a, b) =>
        Number(a.data.streamId - b.data.streamId),
      ),
    enabled: !!organization,
  });

export const useEmployeeStreams = (employee: Address | undefined) =>
  useQuery({
    queryKey: ["streams", "employee", employee],
    queryFn: () => findStreamsByEmployee(rpc, employee as Address),
    enabled: !!employee,
    refetchInterval: REFRESH_MS,
  });

export const useStream = (address: Address) =>
  useQuery({ queryKey: ["stream", address], queryFn: () => fetchStream(rpc, address) });

export const useTranches = (stream: Address) =>
  useQuery({
    queryKey: ["tranches", stream],
    queryFn: async () =>
      (await findTranchesByStream(rpc, stream)).sort((a, b) =>
        Number(a.data.trancheIndex - b.data.trancheIndex),
      ),
    refetchInterval: REFRESH_MS,
  });

/** The wallet's USDC balance; null when its token account does not exist yet. */
export const useUsdcBalance = (owner: Address | undefined) =>
  useQuery({
    queryKey: ["usdc", owner],
    queryFn: async () =>
      fetchTokenBalance(rpc, await findAssociatedTokenAddress(owner as Address, usdcMint)),
    enabled: !!owner,
    refetchInterval: REFRESH_MS,
  });

export const useTokenAccountBalance = (account: Address | undefined) =>
  useQuery({
    queryKey: ["token-account", account],
    queryFn: () => fetchTokenBalance(rpc, account as Address),
    enabled: !!account,
    refetchInterval: REFRESH_MS,
  });

/**
 * Seconds on the chain clock, re-anchored to the latest block time every 30 s and advanced by
 * the local clock in between. Only used for estimates; the program uses its own Clock.
 */
export function useChainNow(tickMs = 200): bigint | null {
  const anchor = useQuery({
    queryKey: ["chain-time"],
    queryFn: fetchChainTime,
    refetchInterval: 30_000,
  });
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), tickMs);
    return () => clearInterval(id);
  }, [tickMs]);
  if (!anchor.data) return null;
  return anchor.data.chain + BigInt(Math.floor((now - anchor.data.local) / 1000));
}
