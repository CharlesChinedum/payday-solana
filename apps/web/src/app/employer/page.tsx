"use client";

import { AppShell } from "@/components/app-shell";
import { EmployerDashboard } from "@/components/employer";
import { WalletGate } from "@/components/wallet";

export default function EmployerPage() {
  return (
    <AppShell title="Employer">
      <WalletGate prompt="Connect the wallet that owns, or will own, your organisation. Set the wallet to Devnet.">
        {(signer) => <EmployerDashboard signer={signer} />}
      </WalletGate>
    </AppShell>
  );
}
