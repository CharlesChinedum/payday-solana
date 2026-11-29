import Link from "next/link";

const steps = [
  [
    "Fund",
    "The employer deposits USDC into the organisation's vault for a period: a month, a week, or ten minutes for a demo.",
  ],
  [
    "Accrue",
    "Every second, part of that tranche becomes the employee's. The schedule lives on chain; nobody can quietly change it.",
  ],
  [
    "Withdraw",
    "The employee withdraws what they have earned whenever they want. The program checks every amount against the clock.",
  ],
];

const faq = [
  [
    "Is this real money?",
    "This build runs on Solana Devnet with test USDC from faucet.circle.com. Nothing here has value.",
  ],
  [
    "Who holds the funds?",
    "A vault owned by a program-derived address. Only the program can move tokens, and only by the rules: to the employee as they earn, or back to the employer after a cancellation.",
  ],
  [
    "Is the live counter my balance?",
    "It is a live estimate calculated in your browser from the on-chain schedule. The program decides the exact amount when you withdraw.",
  ],
];

export default function Home() {
  return (
    <div className="min-h-screen">
      <header className="mx-auto flex max-w-5xl items-center justify-between px-4 py-5">
        <span className="font-semibold tracking-tight">Payday</span>
        <nav className="flex gap-4 text-sm text-neutral-600 dark:text-neutral-400">
          <a href="#how">How it works</a>
          <Link href="/employer">For employers</Link>
          <Link href="/employee">For employees</Link>
        </nav>
      </header>

      <main className="mx-auto max-w-5xl px-4">
        <section className="py-20 sm:py-28">
          <p className="text-sm font-medium text-emerald-700 dark:text-emerald-400">
            Continuous payroll on Solana
          </p>
          <h1 className="mt-3 max-w-3xl text-4xl font-semibold tracking-tight sm:text-6xl">
            Your salary shouldn&apos;t have to wait until payday.
          </h1>
          <p className="mt-6 max-w-2xl text-lg text-neutral-600 dark:text-neutral-400">
            Payday brings continuous payroll to Solana. Organisations fund compensation streams in
            USDC, employees watch their earnings accrue, and withdraw what they&apos;ve earned
            whenever they want.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link
              href="/employer"
              className="inline-flex h-11 items-center rounded-md bg-emerald-700 px-5 font-medium text-white hover:bg-emerald-800 dark:bg-emerald-500 dark:text-neutral-950"
            >
              Get started
            </Link>
            <a
              href="#how"
              className="inline-flex h-11 items-center rounded-md border border-neutral-300 px-5 font-medium hover:bg-neutral-100 dark:border-neutral-700 dark:hover:bg-neutral-900"
            >
              See how it works
            </a>
          </div>
        </section>

        <section
          id="how"
          className="grid gap-8 border-t border-neutral-200 py-16 sm:grid-cols-3 dark:border-neutral-800"
        >
          {steps.map(([title, body], i) => (
            <div key={title}>
              <div className="font-mono text-sm text-neutral-400">0{i + 1}</div>
              <h2 className="mt-2 text-lg font-semibold">{title}</h2>
              <p className="mt-2 text-sm text-neutral-600 dark:text-neutral-400">{body}</p>
            </div>
          ))}
        </section>

        <section className="grid gap-8 border-t border-neutral-200 py-16 sm:grid-cols-2 dark:border-neutral-800">
          <div>
            <h2 className="text-lg font-semibold">For employers</h2>
            <p className="mt-2 text-sm text-neutral-600 dark:text-neutral-400">
              Fund payroll once per period. See exactly what is owed, what was withdrawn and what is
              still in the vault. Every movement is an on-chain transaction you can audit.
            </p>
            <Link
              href="/employer"
              className="mt-4 inline-block text-sm font-medium text-emerald-700 underline dark:text-emerald-400"
            >
              Open the employer dashboard
            </Link>
          </div>
          <div>
            <h2 className="text-lg font-semibold">For employees</h2>
            <p className="mt-2 text-sm text-neutral-600 dark:text-neutral-400">
              Watch your pay accrue by the second and withdraw any part of what you have earned,
              without asking anyone. Funds for the period are locked in the vault before it starts.
            </p>
            <Link
              href="/employee"
              className="mt-4 inline-block text-sm font-medium text-emerald-700 underline dark:text-emerald-400"
            >
              See your earnings
            </Link>
          </div>
        </section>

        <section className="border-t border-neutral-200 py-16 dark:border-neutral-800">
          <h2 className="text-lg font-semibold">Questions</h2>
          <dl className="mt-6 grid gap-6 sm:grid-cols-3">
            {faq.map(([q, a]) => (
              <div key={q}>
                <dt className="font-medium">{q}</dt>
                <dd className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">{a}</dd>
              </div>
            ))}
          </dl>
        </section>
      </main>
    </div>
  );
}
