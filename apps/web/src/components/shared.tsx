"use client";

import { formatUsdc, trancheBalances, type Stream, type Tranche } from "@payday/sdk";
import type { Address } from "@solana/kit";
import { describeError, explorerAddress } from "@/lib/solana";
import { useChainNow, usePlatform, useTranches } from "@/lib/queries";
import { Notice, shortAddress } from "./ui";

export function PlatformStatus() {
  const platform = usePlatform();
  if (platform.isLoading) return null;
  if (platform.error) {
    return <Notice tone="error">Could not reach the RPC: {describeError(platform.error)}</Notice>;
  }
  if (!platform.data) {
    return (
      <Notice tone="warn">
        Payday is not live on this network yet: the platform account was not found. The program may
        not be deployed or initialised. Reads will be empty and transactions will fail.
      </Notice>
    );
  }
  if (platform.data.data.paused) {
    return (
      <Notice tone="warn">The platform is paused. Funding and withdrawals are disabled.</Notice>
    );
  }
  return null;
}

export function AddressLink({ address }: { address: string }) {
  return (
    <a
      href={explorerAddress(address)}
      target="_blank"
      rel="noreferrer"
      className="font-mono text-xs underline decoration-neutral-300 underline-offset-2 hover:decoration-current"
    >
      {shortAddress(address)}
    </a>
  );
}

export const formatTime = (seconds: bigint) =>
  new Date(Number(seconds) * 1000).toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });

export function trancheStatus(t: Tranche, stream: Stream | null, now: bigint): string {
  if (t.cancelledAt !== null || stream?.cancelledAt != null) return "Cancelled";
  if (now < t.startTime) return "Scheduled";
  if (now < t.endTime) return "Streaming";
  return "Fully vested";
}

export function TrancheTable({
  streamAddress,
  stream,
}: {
  streamAddress: Address;
  stream: Stream;
}) {
  const tranches = useTranches(streamAddress);
  const now = useChainNow(1000);
  if (tranches.isLoading) return <p className="text-sm text-neutral-500">Loading tranches…</p>;
  if (tranches.error) return <Notice tone="error">{describeError(tranches.error)}</Notice>;
  if (!tranches.data?.length) {
    return <p className="text-sm text-neutral-500">No tranches funded yet.</p>;
  }
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead className="text-xs text-neutral-500">
          <tr>
            <th className="py-1 pr-3 font-normal">#</th>
            <th className="py-1 pr-3 font-normal">Period</th>
            <th className="py-1 pr-3 text-right font-normal">Funded</th>
            <th className="py-1 pr-3 text-right font-normal">Earned (est.)</th>
            <th className="py-1 pr-3 text-right font-normal">Withdrawn</th>
            <th className="py-1 font-normal">Status</th>
          </tr>
        </thead>
        <tbody className="font-mono tabular-nums">
          {tranches.data.map(({ address, data: t }) => {
            const b = now === null ? null : trancheBalances(t, stream, now);
            return (
              <tr key={address} className="border-t border-neutral-100 dark:border-neutral-800">
                <td className="py-1.5 pr-3">{t.trancheIndex.toString()}</td>
                <td className="py-1.5 pr-3 font-sans text-xs">
                  {formatTime(t.startTime)} → {formatTime(t.endTime)}
                </td>
                <td className="py-1.5 pr-3 text-right">{formatUsdc(t.amount)}</td>
                <td className="py-1.5 pr-3 text-right">{b ? formatUsdc(b.vested) : "—"}</td>
                <td className="py-1.5 pr-3 text-right">{formatUsdc(t.withdrawn)}</td>
                <td className="py-1.5 font-sans text-xs">
                  {now === null ? "—" : trancheStatus(t, stream, now)}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
