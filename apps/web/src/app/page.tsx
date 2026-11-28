import { publicEnv } from "@/lib/env";

export default function Home() {
  return (
    <main className="mx-auto max-w-2xl px-4 py-24">
      <h1 className="text-3xl font-semibold tracking-tight">Payday</h1>
      <p className="mt-2 text-neutral-600">Continuous payroll on Solana.</p>
      <p className="mt-8 font-mono text-xs text-neutral-500">
        {publicEnv.NEXT_PUBLIC_SOLANA_NETWORK} · program {publicEnv.NEXT_PUBLIC_PAYDAY_PROGRAM_ID}
      </p>
    </main>
  );
}
