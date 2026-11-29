"use client";

import { useSelectedWalletAccount, useWalletAccountTransactionSigner } from "@solana/react";
import {
  useConnect,
  useDisconnect,
  type UiWallet,
  type UiWalletAccount,
} from "@wallet-standard/react";
import type { TransactionSigner } from "@solana/kit";
import { useState, type ReactNode } from "react";
import { chain } from "@/lib/solana";
import { Button, Card, Notice, shortAddress } from "./ui";

function ConnectWallet({ wallet, onError }: { wallet: UiWallet; onError: (e: string) => void }) {
  const [, setSelected] = useSelectedWalletAccount();
  const [isConnecting, connect] = useConnect(wallet);
  return (
    <Button
      variant="secondary"
      disabled={isConnecting}
      onClick={async () => {
        try {
          const accounts = await connect();
          if (accounts[0]) setSelected(accounts[0]);
        } catch (e) {
          onError(e instanceof Error ? e.message : String(e));
        }
      }}
    >
      {wallet.icon && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={wallet.icon} alt="" width={16} height={16} />
      )}
      {isConnecting ? "Connecting…" : wallet.name}
    </Button>
  );
}

function DisconnectWallet({ account }: { account: UiWalletAccount }) {
  const [selected, setSelected, wallets] = useSelectedWalletAccount();
  const wallet = wallets.find((w) => w.accounts.some((a) => a.address === account.address));
  if (!wallet || !selected) return null;
  return <DisconnectButton wallet={wallet} onDone={() => setSelected(undefined)} />;
}

function DisconnectButton({ wallet, onDone }: { wallet: UiWallet; onDone: () => void }) {
  const [isDisconnecting, disconnect] = useDisconnect(wallet);
  return (
    <Button
      variant="ghost"
      disabled={isDisconnecting}
      onClick={async () => {
        await disconnect().catch(() => undefined);
        onDone();
      }}
    >
      Disconnect
    </Button>
  );
}

export function WalletPicker() {
  const [selected, , wallets] = useSelectedWalletAccount();
  const [error, setError] = useState<string | null>(null);
  if (selected) {
    return (
      <div className="flex items-center gap-2">
        <span className="rounded-md bg-neutral-100 px-2 py-1 font-mono text-xs dark:bg-neutral-800">
          {shortAddress(selected.address)}
        </span>
        <DisconnectWallet account={selected} />
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-2">
        {wallets.length === 0 && (
          <span className="text-sm text-neutral-500">
            No Solana wallet found. Install Phantom or Solflare and set it to Devnet.
          </span>
        )}
        {wallets.map((w) => (
          <ConnectWallet key={w.name} wallet={w} onError={setError} />
        ))}
      </div>
      {error && <Notice tone="error">{error}</Notice>}
    </div>
  );
}

function WithSigner({
  account,
  children,
}: {
  account: UiWalletAccount;
  children: (signer: TransactionSigner) => ReactNode;
}) {
  const signer = useWalletAccountTransactionSigner(account, chain);
  return <>{children(signer)}</>;
}

/** Renders its children with a transaction signer once a wallet account is connected. */
export function WalletGate({
  prompt,
  children,
}: {
  prompt: string;
  children: (signer: TransactionSigner) => ReactNode;
}) {
  const [selected] = useSelectedWalletAccount();
  if (!selected) {
    return (
      <Card title="Connect a wallet">
        <p className="mb-4 text-sm text-neutral-600 dark:text-neutral-400">{prompt}</p>
        <WalletPicker />
      </Card>
    );
  }
  return (
    <WithSigner key={selected.address} account={selected}>
      {children}
    </WithSigner>
  );
}
