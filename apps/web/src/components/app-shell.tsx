"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { PlatformStatus } from "./shared";
import { TransactionLog } from "./tx";
import { WalletPicker } from "./wallet";

export function AppShell({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="min-h-screen bg-neutral-50 text-neutral-900 dark:bg-neutral-950 dark:text-neutral-100">
      <header className="border-b border-neutral-200 bg-white dark:border-neutral-800 dark:bg-neutral-900">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <nav className="flex items-center gap-4 text-sm">
            <Link href="/" className="font-semibold tracking-tight">
              Payday
            </Link>
            <Link
              href="/employer"
              className="text-neutral-600 hover:text-current dark:text-neutral-400"
            >
              Employer
            </Link>
            <Link
              href="/employee"
              className="text-neutral-600 hover:text-current dark:text-neutral-400"
            >
              Employee
            </Link>
            <span className="rounded bg-amber-100 px-1.5 py-0.5 text-xs text-amber-900 dark:bg-amber-900 dark:text-amber-100">
              Devnet
            </span>
          </nav>
          <WalletPicker />
        </div>
      </header>
      <main className="mx-auto max-w-5xl space-y-6 px-4 py-8">
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        <PlatformStatus />
        {children}
        <TransactionLog />
      </main>
    </div>
  );
}
