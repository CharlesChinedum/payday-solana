"use client";

import { create } from "zustand";

export type TxRecord = {
  label: string;
  status: "pending" | "confirmed" | "failed";
  signature?: string;
  error?: string;
  at: number;
};

type PaydayStore = {
  organization: string | null;
  setOrganization: (address: string | null) => void;
  transactions: TxRecord[];
  pushTx: (tx: TxRecord) => number;
  updateTx: (index: number, patch: Partial<TxRecord>) => void;
};

export const usePaydayStore = create<PaydayStore>((set, get) => ({
  organization: null,
  setOrganization: (organization) => set({ organization }),
  transactions: [],
  pushTx: (tx) => {
    set({ transactions: [...get().transactions, tx] });
    return get().transactions.length - 1;
  },
  updateTx: (index, patch) =>
    set({
      transactions: get().transactions.map((t, i) => (i === index ? { ...t, ...patch } : t)),
    }),
}));
