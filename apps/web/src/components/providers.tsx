"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { SelectedWalletAccountContextProvider } from "@solana/react";
import type { UiWallet } from "@wallet-standard/react";
import { useState, type ReactNode } from "react";

const STORAGE_KEY = "payday:selected-wallet";

const stateSync = {
  getSelectedWallet: () => {
    try {
      return localStorage.getItem(STORAGE_KEY);
    } catch {
      return null;
    }
  },
  storeSelectedWallet: (key: string) => {
    try {
      localStorage.setItem(STORAGE_KEY, key);
    } catch {
      // Storage can be unavailable (private mode); the wallet simply is not remembered.
    }
  },
  deleteSelectedWallet: () => {
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // See above.
    }
  },
};

const supportsSolana = (wallet: UiWallet) =>
  wallet.chains.some((c) => c.startsWith("solana:")) &&
  wallet.features.includes("solana:signTransaction");

export function Providers({ children }: { children: ReactNode }) {
  const [client] = useState(
    () => new QueryClient({ defaultOptions: { queries: { retry: 1, staleTime: 5_000 } } }),
  );
  return (
    <QueryClientProvider client={client}>
      <SelectedWalletAccountContextProvider filterWallets={supportsSolana} stateSync={stateSync}>
        {children}
      </SelectedWalletAccountContextProvider>
    </QueryClientProvider>
  );
}
