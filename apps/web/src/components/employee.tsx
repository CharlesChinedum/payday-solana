"use client";

import {
  formatUsdc,
  getCreateAtaIdempotentInstruction,
  getWithdrawInstruction,
  splitUsdc,
  trancheBalances,
  type Organization,
  type Stream,
  type Tranche,
  type WithAddress,
} from "@payday/sdk";
import { positiveUsdcAmountSchema } from "@payday/validation";
import type { Address, Instruction, TransactionSigner } from "@solana/kit";
import { useState } from "react";
import {
  useChainNow,
  useEmployeeStreams,
  useOrganization,
  useTranches,
  useUsdcBalance,
} from "@/lib/queries";
import { usdcMint } from "@/lib/solana";
import { AddressLink, formatTime, trancheStatus } from "./shared";
import { TxError, useSendTx } from "./tx";
import { Button, Card, Input, Notice, Stat } from "./ui";

/**
 * Withdrawals are sized a few seconds behind the estimated chain clock so the amount never
 * exceeds what the program computes from its own Clock when the transaction lands.
 */
const SAFETY_SECONDS = 10n;

export function EmployeeDashboard({ signer }: { signer: TransactionSigner }) {
  const streams = useEmployeeStreams(signer.address);
  const wallet = useUsdcBalance(signer.address);
  return (
    <div className="space-y-6">
      <Card title="Your wallet">
        <Stat label="USDC in wallet" value={formatUsdc(wallet.data ?? 0n)} />
      </Card>
      {streams.isLoading && <p className="text-sm text-neutral-500">Finding your streams…</p>}
      {streams.data?.length === 0 && (
        <Card>
          <p className="text-sm text-neutral-600 dark:text-neutral-400">
            No pay streams point at this wallet yet. Share your address with your employer:{" "}
            <span className="font-mono text-xs">{signer.address}</span>
          </p>
        </Card>
      )}
      {streams.data?.map((s) => (
        <StreamCard key={s.address} signer={signer} stream={s} />
      ))}
    </div>
  );
}

function StreamCard({
  signer,
  stream,
}: {
  signer: TransactionSigner;
  stream: WithAddress<Stream>;
}) {
  const org = useOrganization(stream.data.organization);
  const tranches = useTranches(stream.address);
  const now = useChainNow(100);
  const { send, busy, error } = useSendTx(signer);

  const list = tranches.data ?? [];
  const live =
    now === null
      ? null
      : list.reduce(
          (sum, t) => {
            const b = trancheBalances(t.data, stream.data, now);
            return {
              vested: sum.vested + b.vested,
              claimable: sum.claimable + b.claimable,
              withdrawn: sum.withdrawn + t.data.withdrawn,
              funded: sum.funded + t.data.amount,
            };
          },
          { vested: 0n, claimable: 0n, withdrawn: 0n, funded: 0n },
        );

  async function withdraw(parts: { tranche: WithAddress<Tranche>; amount: bigint }[]) {
    const organization = org.data;
    if (!organization || parts.length === 0) return;
    const total = parts.reduce((s, p) => s + p.amount, 0n);
    await send(`Withdraw ${formatUsdc(total, 6)} USDC`, async () => {
      const ixs: Instruction[] = [
        await getCreateAtaIdempotentInstruction({
          payer: signer,
          owner: signer.address,
          mint: usdcMint,
        }),
      ];
      for (const p of parts) {
        ixs.push(await withdrawIx(signer, stream, organization, p.tranche, p.amount));
      }
      return ixs;
    });
  }

  function withdrawMax() {
    if (now === null) return;
    const at = now - SAFETY_SECONDS;
    const parts = list
      .map((t) => ({ tranche: t, amount: trancheBalances(t.data, stream.data, at).claimable }))
      .filter((p) => p.amount > 0n);
    return withdraw(parts);
  }

  const [main, tail] = splitUsdc(live?.claimable ?? 0n);
  const maxAmount =
    now === null
      ? 0n
      : list.reduce(
          (s, t) => s + trancheBalances(t.data, stream.data, now - SAFETY_SECONDS).claimable,
          0n,
        );

  return (
    <Card
      title={
        <span>
          Stream #{stream.data.streamId.toString()} from organisation{" "}
          <AddressLink address={stream.data.organization} />
        </span>
      }
    >
      <div className="grid gap-6 sm:grid-cols-[2fr_1fr_1fr_1fr]">
        <div>
          <div className="text-xs text-neutral-500">Available to withdraw · live estimate</div>
          <div className="mt-1 font-mono text-4xl font-semibold tracking-tight tabular-nums">
            {main}
            <span className="text-2xl text-neutral-400">{tail}</span>
            <span className="ml-2 text-base font-normal text-neutral-500">USDC</span>
          </div>
          <div className="mt-1 text-xs text-neutral-500">
            Calculated in your browser from the on-chain schedule and the chain clock. The program
            decides the exact amount when you withdraw.
          </div>
        </div>
        <Stat label="Earned so far (est.)" value={formatUsdc(live?.vested ?? 0n)} />
        <Stat label="Withdrawn (on chain)" value={formatUsdc(live?.withdrawn ?? 0n)} />
        <Stat label="Total funded" value={formatUsdc(live?.funded ?? 0n)} />
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-3">
        <Button onClick={withdrawMax} disabled={busy || maxAmount === 0n || !org.data}>
          {busy ? "Confirming…" : `Withdraw ${formatUsdc(maxAmount, 6)} USDC`}
        </Button>
        <span className="text-xs text-neutral-500">
          Exact amount, sized {SAFETY_SECONDS.toString()} s behind the chain clock.
        </span>
      </div>
      <div className="mt-3">
        <TxError error={error} />
      </div>

      <div className="mt-6 space-y-2">
        <div className="text-xs font-medium text-neutral-500">Funding periods</div>
        {list.length === 0 && (
          <p className="text-sm text-neutral-500">Your employer has not funded this stream yet.</p>
        )}
        {list.map((t) => (
          <TrancheRow
            key={t.address}
            tranche={t}
            stream={stream.data}
            now={now}
            busy={busy}
            onWithdraw={(amount) => withdraw([{ tranche: t, amount }])}
          />
        ))}
      </div>
    </Card>
  );
}

function TrancheRow({
  tranche,
  stream,
  now,
  busy,
  onWithdraw,
}: {
  tranche: WithAddress<Tranche>;
  stream: Stream;
  now: bigint | null;
  busy: boolean;
  onWithdraw: (amount: bigint) => void;
}) {
  const [amount, setAmount] = useState("");
  const [invalid, setInvalid] = useState<string | null>(null);
  const t = tranche.data;
  const b = now === null ? null : trancheBalances(t, stream, now);
  return (
    <div className="flex flex-col gap-2 rounded-md border border-neutral-100 p-3 text-sm sm:flex-row sm:items-center sm:justify-between dark:border-neutral-800">
      <div>
        <div>
          {formatUsdc(t.amount)} USDC · {formatTime(t.startTime)} → {formatTime(t.endTime)}
        </div>
        <div className="text-xs text-neutral-500">
          {now === null ? "" : trancheStatus(t, stream, now)} · claimable ≈{" "}
          {formatUsdc(b?.claimable ?? 0n, 6)} · withdrawn {formatUsdc(t.withdrawn)}
        </div>
      </div>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          const parsed = positiveUsdcAmountSchema.safeParse(amount);
          if (!parsed.success) return setInvalid("Enter an amount like 5 or 0.25");
          if (b && parsed.data > b.claimable) {
            return setInvalid(`At most ${formatUsdc(b.claimable, 6)} is claimable right now`);
          }
          setInvalid(null);
          onWithdraw(parsed.data);
          setAmount("");
        }}
      >
        <Input
          className="w-32"
          inputMode="decimal"
          placeholder="Amount"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
        />
        <Button type="submit" variant="secondary" disabled={busy}>
          Withdraw
        </Button>
      </form>
      {invalid && <Notice tone="error">{invalid}</Notice>}
    </div>
  );
}

function withdrawIx(
  signer: TransactionSigner,
  stream: WithAddress<Stream>,
  organization: Organization,
  tranche: WithAddress<Tranche>,
  amount: bigint,
) {
  return getWithdrawInstruction({
    employee: signer,
    organizationAddress: stream.data.organization as Address,
    organization,
    streamAddress: stream.address,
    trancheAddress: tranche.address,
    tranche: tranche.data,
    usdcMint,
    amount,
  });
}
