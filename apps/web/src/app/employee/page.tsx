"use client";

import { AppShell } from "@/components/app-shell";
import { EmployeeDashboard } from "@/components/employee";
import { WalletGate } from "@/components/wallet";

export default function EmployeePage() {
  return (
    <AppShell title="Your earnings">
      <WalletGate prompt="Connect the wallet your employer pays. Set the wallet to Devnet.">
        {(signer) => <EmployeeDashboard signer={signer} />}
      </WalletGate>
    </AppShell>
  );
}
