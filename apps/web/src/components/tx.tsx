"use client";

import { useQueryClient } from "@tanstack/react-query";
import type { Instruction, TransactionSigner } from "@solana/kit";
import { useState } from "react";
import { describeError, explorerTx, sendInstructions } from "@/lib/solana";
import { usePaydayStore } from "@/lib/store";
import { Card, Notice } from "./ui";

/** Sends instructions, records the outcome, and refreshes chain reads after confirmation. */
export function useSendTx(signer: TransactionSigner) {
  const queryClient = useQueryClient();
  const { pushTx, updateTx } = usePaydayStore();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send(label: string, build: () => Promise<Instruction[]>): Promise<boolean> {
    setBusy(true);
    setError(null);
    const index = pushTx({ label, status: "pending", at: Date.now() });
    try {
      const signature = await sendInstructions(signer, await build());
      updateTx(index, { status: "confirmed", signature });
      await queryClient.invalidateQueries();
      return true;
    } catch (e) {
      const message = describeError(e);
      updateTx(index, { status: "failed", error: message });
      setError(message);
      return false;
    } finally {
      setBusy(false);
    }
  }

  return { send, busy, error };
}

export function TransactionLog() {
  const transactions = usePaydayStore((s) => s.transactions);
  if (transactions.length === 0) return null;
  return (
    <Card title="Transactions this session">
      <ul className="space-y-2 text-sm">
        {[...transactions].reverse().map((t, i) => (
          <li key={`${t.at}-${i}`} className="flex flex-wrap items-center justify-between gap-2">
            <span>{t.label}</span>
            {t.status === "pending" && (
              <span className="text-neutral-500">Waiting for confirmation…</span>
            )}
            {t.status === "confirmed" && t.signature && (
              <a
                className="font-mono text-xs text-emerald-700 underline dark:text-emerald-400"
                href={explorerTx(t.signature)}
                target="_blank"
                rel="noreferrer"
              >
                Confirmed · {t.signature.slice(0, 10)}… ↗
              </a>
            )}
            {t.status === "failed" && (
              <span className="text-red-700 dark:text-red-400">Failed</span>
            )}
          </li>
        ))}
      </ul>
    </Card>
  );
}

export function TxError({ error }: { error: string | null }) {
  return error ? <Notice tone="error">{error}</Notice> : null;
}
