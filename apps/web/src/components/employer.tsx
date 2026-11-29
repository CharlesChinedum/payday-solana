"use client";

import {
  formatUsdc,
  getCreateOrganizationInstruction,
  getCreateStreamInstruction,
  getFundTrancheInstruction,
  validateTrancheSchedule,
  type Organization,
  type Stream,
} from "@payday/sdk";
import { positiveUsdcAmountSchema, solanaAddressSchema } from "@payday/validation";
import type { Address, TransactionSigner } from "@solana/kit";
import { useState } from "react";
import {
  useChainNow,
  useOrganization,
  useOrganizationStreams,
  useOrganizations,
  useTokenAccountBalance,
  useUsdcBalance,
} from "@/lib/queries";
import { usdcMint } from "@/lib/solana";
import { usePaydayStore } from "@/lib/store";
import { AddressLink, TrancheTable } from "./shared";
import { TxError, useSendTx } from "./tx";
import { Button, Card, Input, Notice, Stat } from "./ui";

const PRESETS: [label: string, seconds: bigint][] = [
  ["10 minutes", 600n],
  ["1 hour", 3_600n],
  ["7 days", 7n * 86_400n],
  ["30 days", 30n * 86_400n],
];

function toLocalInput(seconds: bigint): string {
  const d = new Date(Number(seconds) * 1000);
  const pad = (n: number) => n.toString().padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

const fromLocalInput = (value: string): bigint | null => {
  const ms = new Date(value).getTime();
  return Number.isNaN(ms) ? null : BigInt(Math.floor(ms / 1000));
};

export function EmployerDashboard({ signer }: { signer: TransactionSigner }) {
  const organizations = useOrganizations(signer.address);
  const { organization: selected, setOrganization } = usePaydayStore();
  const { send, busy, error } = useSendTx(signer);
  const active =
    organizations.data?.find((o) => o.address === selected)?.address ??
    organizations.data?.[0]?.address;

  async function createOrganization() {
    let created: Address | null = null;
    const ok = await send("Create organisation", async () => {
      const { instruction, organization } = await getCreateOrganizationInstruction({
        authority: signer,
        organizationId: BigInt(Date.now()),
        usdcMint,
      });
      created = organization;
      return [instruction];
    });
    if (ok && created) setOrganization(created);
  }

  return (
    <div className="space-y-6">
      <Card
        title="Organisation"
        action={
          <Button onClick={createOrganization} disabled={busy}>
            {busy ? "Confirming…" : "Create organisation"}
          </Button>
        }
      >
        {organizations.isLoading && <p className="text-sm text-neutral-500">Looking up…</p>}
        {organizations.data?.length === 0 && (
          <p className="text-sm text-neutral-500">
            This wallet does not manage an organisation yet. Create one to get a USDC vault.
          </p>
        )}
        {!!organizations.data?.length && (
          <select
            className="h-9 rounded-md border border-neutral-300 bg-white px-2 font-mono text-sm dark:border-neutral-700 dark:bg-neutral-900"
            value={active}
            onChange={(e) => setOrganization(e.target.value)}
          >
            {organizations.data.map((o) => (
              <option key={o.address} value={o.address}>
                {o.address} · id {o.data.organizationId.toString()}
              </option>
            ))}
          </select>
        )}
        <div className="mt-3">
          <TxError error={error} />
        </div>
      </Card>
      <EmployerWallet owner={signer.address} />
      {active && <OrganizationView signer={signer} address={active} />}
    </div>
  );
}

function EmployerWallet({ owner }: { owner: Address }) {
  const balance = useUsdcBalance(owner);
  const empty = balance.data === null || balance.data === 0n;
  return (
    <Card title="Your wallet">
      <Stat
        label="USDC balance"
        value={balance.isLoading ? "…" : formatUsdc(balance.data ?? 0n)}
        hint={`Mint ${usdcMint.slice(0, 4)}…${usdcMint.slice(-4)}`}
      />
      {!balance.isLoading && empty && (
        <p className="mt-3 text-sm">
          No Devnet USDC yet.{" "}
          <a
            className="text-emerald-700 underline dark:text-emerald-400"
            href="https://faucet.circle.com"
            target="_blank"
            rel="noreferrer"
          >
            Get test USDC from faucet.circle.com ↗
          </a>{" "}
          (choose Solana Devnet).
        </p>
      )}
    </Card>
  );
}

function OrganizationView({ signer, address }: { signer: TransactionSigner; address: Address }) {
  const org = useOrganization(address);
  const vault = useTokenAccountBalance(org.data?.vault);
  const streams = useOrganizationStreams(address);
  if (!org.data) return <p className="text-sm text-neutral-500">Loading organisation…</p>;
  const o = org.data;
  const outstanding = o.totalFunded - o.totalWithdrawn - o.totalRefunded;
  return (
    <>
      <Card
        title={
          <>
            Vault · <AddressLink address={o.vault} />
          </>
        }
      >
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-5">
          <Stat label="Vault balance" value={formatUsdc(vault.data ?? 0n)} hint="Tokens held" />
          <Stat label="Outstanding" value={formatUsdc(outstanding)} hint="Owed to employees" />
          <Stat label="Total funded" value={formatUsdc(o.totalFunded)} />
          <Stat label="Withdrawn" value={formatUsdc(o.totalWithdrawn)} />
          <Stat label="Refunded" value={formatUsdc(o.totalRefunded)} />
        </div>
      </Card>
      <CreateStream signer={signer} address={address} organization={o} />
      <Card title={`Streams (${streams.data?.length ?? 0})`}>
        {streams.data?.length === 0 && (
          <p className="text-sm text-neutral-500">No streams yet. Add an employee above.</p>
        )}
        <div className="space-y-6">
          {streams.data?.map((s) => (
            <div
              key={s.address}
              className="space-y-3 border-t border-neutral-100 pt-4 first:border-0 first:pt-0 dark:border-neutral-800"
            >
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
                <span className="font-medium">Stream #{s.data.streamId.toString()}</span>
                <span className="text-neutral-500">
                  Employee <AddressLink address={s.data.employee} />
                </span>
                <span className="text-neutral-500">
                  Account <AddressLink address={s.address} />
                </span>
                {s.data.cancelledAt !== null && <span className="text-red-600">Cancelled</span>}
              </div>
              <TrancheTable streamAddress={s.address} stream={s.data} />
              <FundTranche
                signer={signer}
                organizationAddress={address}
                organization={o}
                streamAddress={s.address}
                stream={s.data}
              />
            </div>
          ))}
        </div>
      </Card>
    </>
  );
}

function CreateStream({
  signer,
  address,
  organization,
}: {
  signer: TransactionSigner;
  address: Address;
  organization: Organization;
}) {
  const [employee, setEmployee] = useState("");
  const [invalid, setInvalid] = useState<string | null>(null);
  const { send, busy, error } = useSendTx(signer);
  return (
    <Card title="Add an employee stream">
      <form
        className="flex flex-col gap-2 sm:flex-row"
        onSubmit={async (e) => {
          e.preventDefault();
          const parsed = solanaAddressSchema.safeParse(employee);
          if (!parsed.success) return setInvalid("Enter the employee's Solana wallet address.");
          setInvalid(null);
          const ok = await send(`Create stream #${organization.nextStreamId}`, async () => [
            (
              await getCreateStreamInstruction({
                authority: signer,
                organizationAddress: address,
                organization,
                employee: parsed.data,
              })
            ).instruction,
          ]);
          if (ok) setEmployee("");
        }}
      >
        <Input
          placeholder="Employee wallet address"
          value={employee}
          onChange={(e) => setEmployee(e.target.value)}
          className="font-mono"
        />
        <Button type="submit" disabled={busy}>
          {busy ? "Confirming…" : "Create stream"}
        </Button>
      </form>
      <div className="mt-2 space-y-2">
        {invalid && <Notice tone="error">{invalid}</Notice>}
        <TxError error={error} />
      </div>
    </Card>
  );
}

function FundTranche(props: {
  signer: TransactionSigner;
  organizationAddress: Address;
  organization: Organization;
  streamAddress: Address;
  stream: Stream;
}) {
  const { signer, stream } = props;
  const now = useChainNow(1000);
  const [amount, setAmount] = useState("");
  const [start, setStart] = useState<string | null>(null);
  const [end, setEnd] = useState<string | null>(null);
  const [duration, setDuration] = useState<bigint | null>(30n * 86_400n);
  const [invalid, setInvalid] = useState<string | null>(null);
  const { send, busy, error } = useSendTx(signer);
  if (now === null) return null;

  const defaultStart = stream.lastTrancheEndTime > now ? stream.lastTrancheEndTime : now;
  const startValue = start ?? toLocalInput(defaultStart);
  const endValue = end ?? toLocalInput(defaultStart + (duration ?? 30n * 86_400n));

  function preset(seconds: bigint) {
    setStart(null);
    setEnd(toLocalInput(defaultStart + seconds));
    setDuration(seconds);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const parsedAmount = positiveUsdcAmountSchema.safeParse(amount);
    if (!parsedAmount.success) return setInvalid("Enter a USDC amount like 100 or 12.50.");
    // A start chosen as "now" in the minute picker rounds down; keep the exact default instead.
    const startTime =
      start === null || startValue === toLocalInput(defaultStart)
        ? defaultStart
        : fromLocalInput(startValue);
    const endTime =
      duration !== null && startTime !== null ? startTime + duration : fromLocalInput(endValue);
    if (startTime === null || endTime === null) return setInvalid("Choose a start and an end.");
    const problem = validateTrancheSchedule({
      amount: parsedAmount.data,
      start: startTime,
      end: endTime,
      now: now ?? 0n,
      lastTrancheEndTime: stream.lastTrancheEndTime,
      streamCancelled: stream.cancelledAt !== null,
    });
    if (problem) return setInvalid(problem);
    setInvalid(null);
    const ok = await send(
      `Fund ${formatUsdc(parsedAmount.data)} USDC to stream #${stream.streamId}`,
      async () => [
        (
          await getFundTrancheInstruction({
            ...props,
            authority: signer,
            usdcMint,
            amount: parsedAmount.data,
            startTime,
            endTime,
          })
        ).instruction,
      ],
    );
    if (ok) {
      setAmount("");
      setStart(null);
      setEnd(null);
      setDuration(30n * 86_400n);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-2 rounded-md bg-neutral-50 p-3 dark:bg-neutral-950">
      <div className="text-xs font-medium text-neutral-600 dark:text-neutral-400">
        Fund a tranche
      </div>
      <div className="grid gap-2 sm:grid-cols-[1fr_1fr_1fr_auto]">
        <Input
          inputMode="decimal"
          placeholder="Amount (USDC)"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
        />
        <Input
          type="datetime-local"
          aria-label="Start"
          value={startValue}
          onChange={(e) => setStart(e.target.value)}
        />
        <Input
          type="datetime-local"
          aria-label="End"
          value={endValue}
          onChange={(e) => {
            setEnd(e.target.value);
            setDuration(null);
          }}
        />
        <Button type="submit" disabled={busy}>
          {busy ? "Confirming…" : "Fund"}
        </Button>
      </div>
      <div className="flex flex-wrap items-center gap-1 text-xs text-neutral-500">
        Duration from start:
        {PRESETS.map(([label, seconds]) => (
          <button
            key={label}
            type="button"
            onClick={() => preset(seconds)}
            className="rounded border border-neutral-200 px-2 py-0.5 hover:bg-white dark:border-neutral-700 dark:hover:bg-neutral-900"
          >
            {label}
          </button>
        ))}
      </div>
      {invalid && <Notice tone="error">{invalid}</Notice>}
      <TxError error={error} />
    </form>
  );
}
