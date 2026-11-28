# Initial assessment

Date: 28 November 2026. Covers the original NEAR repository, the local development environment, what carries over to Solana, the main risks, and the build order.

## 1. The original repository

[charleschinedum/payday](https://github.com/charleschinedum/payday) (`main` at `f03f3d6`) is a working NEAR testnet product: "per-second USDC payroll on NEAR". About 10.8k lines.

| Part | What it is |
|---|---|
| `contract/` | One NEAR Rust contract (`lib.rs`, 1,081 lines) plus 70 unit, 9 sandbox integration and 8 sandbox security tests. Streams are single records `{employer, worker, deposit, withdrawn, start, stop}`. Funding is `ft_transfer_call` with up to 25 streams per call. Payouts are async cross-contract calls settled in callbacks. Fees per stream and per payout. |
| `mock-usdc/` | A NEP-141 test token with public `mint`. |
| `web/` | One Next.js 16 app that is both the frontend and the backend (API routes: relayer, onboarding, faucet, quotes, OG cards, rates). No database: everything is read from chain. |
| `AUDIT.md` | Three rounds of AI-assisted security review, with findings and fixes. |

There is no NestJS backend, no database, no indexer, no SDK package and no monorepo. The architecture is NEAR-specific throughout, as the brief expected.

### Tied to NEAR (discard)

- The contract: async cross-contract payouts and callbacks, NEP-141 `ft_transfer_call` funding, NEP-145 storage registration fees, NEAR storage staking and stream deletion to recover it, owed balances for failed payouts, upgrade-through-self.
- Implicit accounts made from in-browser ed25519 keys and 12-word phrases (`keys.ts`, `KeyBackup.tsx`). On Solana the wallet layer replaces this (Wallet Standard plus an embedded wallet provider).
- The meta-transaction relayer (NEP-366 delegate actions). The Solana equivalent is a fee payer that co-signs a transaction, which is a different validation model.
- NEAR Intents (1Click) cross-chain cash-out and Sputnik DAO payroll. Out of scope for the MVP.
- Per-stream and per-payout protocol fees. The brief has no protocol fees; they existed on NEAR to pay for storage and gas.

### Reusable (concepts and some code)

| Item | Reuse | Notes |
|---|---|---|
| Vesting rule `floor(A·(t−S)/(E−S))`, capped | Concept and test cases | Same formula as the brief. Its boundary tests carry over. |
| `money.ts`: `parseUsdc`, `formatUsdc`, `splitUsdc`, `usdcDecimal` | Port into `packages/sdk` | bigint-only parsing and formatting that refuses commas. Matches the integer-only rule. |
| `vestedSmooth`: interpolation between chain reads | Concept | The live counter needs a chain-time offset on Solana (see risk R3). |
| `csv.ts`: CSV parse and export | Port with changes | Columns change to wallet address, amount, schedule. Keep its strict validation. |
| `payslip.ts`: splitting earnings across months by the vesting rule | Concept and tests | The new payslips read from indexed chain data, not live accounts only. |
| `policy.ts` and `preflight.ts`: relayer allowlist and chain pre-flight | Design pattern | The sponsor service uses the same layered model: policy, then signature, then simulation, then budget. |
| `limits.ts`: per-IP (IPv6 by /64) and per-sender limits, balance floor | Port | Maps directly onto sponsor limits. |
| `csp.ts` and `proxy.ts`: nonce CSP | Port | Same Next.js version line. |
| Design language: "ink and gold" tokens, Geist, a document-style payslip, a seconds ruler | Starting point | Restrained, not purple, not generic crypto. Fits the brief's design direction. Rebuilt on shadcn/ui. |
| AUDIT.md findings | Threat model input | H-01 (unverified relays), H-04 (per-instance rate limits), M-09 (cross-origin simple POSTs) and M-02 (spam-filling a victim's list) all have Solana equivalents. |

Nothing from the original is copied wholesale. Ported code arrives with its tests, inside the package that owns it.

## 2. Development environment

| Tool | Found | Notes |
|---|---|---|
| Node | 24.10.0 | |
| pnpm | 11.25.0 | |
| Rust | 1.99.1 stable | Plus nightly and several pinned toolchains |
| Solana CLI (active) | Agave 2.1.21 | Its platform-tools v1.43 bundles cargo 1.79, which cannot parse current crates (`edition2024`). The Anchor build fails with it. |
| Solana CLI (installed, not active) | 2.3.13, 3.0.13 | 2.3.13 builds Anchor 0.32.1. The project scripts put it first on `PATH` and do not change the global active release. |
| Anchor / avm | 0.32.1 | |
| Docker | 28.4.0 installed, daemon not running | Needed for local PostgreSQL. |
| psql | Not installed | Not required if Postgres runs in Docker. |
| gh | 2.105.0, signed in | |
| Solana config | localnet, `~/.config/solana/id.json` | |

Network: `static.crates.io` failed to resolve once at the start, then worked. Builds retry.

## 3. Major technical risks

| # | Risk | Impact | Mitigation |
|---|---|---|---|
| R1 | **Organisation PDA seeded by `authority` breaks ownership transfer.** After `transfer_organization_authority`, the PDA can no longer be derived from the new owner. | Transfer would orphan the organisation, or force an account migration. | Add an immutable `creator` field and seed with it: `["organization", creator, organization_id]`. At creation `creator == authority`, so the derivation in the brief is unchanged for new organisations. Recorded as ADR-0004. |
| R2 | **Vesting after cancellation.** If cancellation re-scaled the schedule, employees could lose or gain pay. | Wrong earned and refundable amounts. | Vest at `min(t, effective_end)` using the original `(S, E)` rate. Cancelling never changes what was earned before the cancellation. ADR-0005. |
| R3 | **Clock skew.** Solana's `Clock::unix_timestamp` can differ from wall-clock time by seconds. A "withdraw all" amount computed from the browser clock can exceed what the program sees as vested, and the transaction fails. | Failed withdrawals, confused users. | The SDK computes the maximum from the latest confirmed block time, which is never later than the execution clock. Vesting only grows, so that amount stays valid. The live counter shows an estimate and is labelled as one. |
| R4 | **Event delivery.** `emit!` writes to program logs, which RPC nodes truncate at 10 KB. | The indexer misses events. | Use Anchor `emit_cpi!` (self-CPI, stored in inner instructions). Reconcile against accounts in any case. ADR-0006. |
| R5 | **Many tranches per employee.** Each withdrawal names one tranche. Many open tranches mean many transactions. | Poor withdrawal UX. | Phase 4 ships single-tranche `withdraw` first. `withdraw_batch` is bounded and uses typed `remaining_accounts` checks, only if it fits in compute and size limits. Otherwise the SDK packs several `withdraw` instructions into one transaction. |
| R6 | **Sponsor abuse.** A fee payer that signs arbitrary transactions can be drained. Sponsored ATA creation is a rent-farming vector, because the owner can close the ATA and keep the rent. | Lost SOL, service down. | Allowlist exact Payday instructions and account layouts. Require the employee signature. Simulate. Per-wallet and per-IP limits in shared storage (AUDIT H-04). A SOL floor. At most one sponsored ATA per wallet. A kill switch. |
| R7 | **Devnet USDC supply.** Circle's devnet faucet gives small amounts per request. The mint is pinned at `initialize_platform` and cannot change afterwards. | Demo blocked by faucet limits, or the wrong mint pinned for good. | Decide before Devnet initialisation: Circle devnet USDC, or a Payday-controlled 6-decimal test mint with an in-app faucet. The program does not care, since it pins whatever mint the deployment configures. **Decided: Circle devnet USDC (ADR-0009).** |
| R8 | **Payroll run partial failure.** Several employees per run, several transactions, no atomicity. | Double funding on retry. | Each item records the tranche PDA it targets. A retry first reads chain state, and the tranche index makes a second funding of the same slot fail on-chain (`init`). The UI shows per-item state. |
| R9 | **Concurrent stream and tranche creation.** IDs come from `next_stream_id` and `next_tranche_index`, so two transactions in flight for the same organisation collide. | One transaction fails. | Expected and safe: the second `init` fails. Payroll orchestration orders these transactions and retries with fresh IDs. |
| R10 | **Vault surplus.** Anyone can send USDC to the vault. `vault.amount > outstanding` is then stranded. | Stuck funds, no loss. | Known limitation. A later owner-only `sweep_surplus` (bounded by `vault − outstanding`) can recover it. |
| R11 | **Toolchain drift.** Agave 2.3 and Anchor 0.32 must stay aligned. The active global CLI is older. | Builds break on other machines and in CI. | Pin versions in `Anchor.toml` and `rust-toolchain.toml`. `scripts/env.sh` selects the toolchain. CI installs exact versions. |
| R12 | **Embedded wallet custody.** Vendors differ: TEE, MPC or key sharding, and whether keys can be exported. | Lock-in, or a custodial model presented as self-custody. | Evaluate in Phase 7 against the brief's criteria behind a wallet abstraction. Candidates: Privy, Turnkey, Dynamic, Web3Auth, Para. Every candidate must support `signTransaction` without sending, which sponsorship requires. |

## 4. Implementation sequence

The critical path is the program. Accounting correctness gates everything else.

```text
Phase 0  repo, toolchain, scaffolds, CI
   │
Phase 1  platform + organisation + vault ─┐
Phase 2  streams, tranches, vesting core  │  program (sequential, each its own branch)
Phase 3  fund_tranche                     │
Phase 4  withdraw                         │
Phase 5  cancel + refund ─────────────────┘
   │
Phase 6  SDK (PDA, decode, ix builders, TS vesting checked against Rust vectors)
   │
   ├── Phase 7–9   web foundation → employer → employee   (parallel with 10)
   ├── Phase 10    API, Prisma, auth, indexer             (parallel with 7–9)
   └── Phase 11    sponsor                                (after 4 and 6)
   │
Phase 12 Devnet deploy, end-to-end, demo
```

Work that can run in parallel once Phase 6 lands: the web foundation and design system (Phase 7) and the Prisma schema, auth and indexer (Phase 10). The landing page and design system can start earlier because they do not depend on the SDK.

Program testing: pure Rust unit tests and property tests for `utils/vesting.rs` and `utils/accounting.rs`. Instruction tests run against LiteSVM, which allows clock warping, so vesting boundaries are tested at exact seconds. A smaller `anchor test` suite runs on a local validator for end-to-end confidence.

## 5. Git workflow

- `main` is stable. `development` is for integration. Each change gets its own `feature/`, `fix/`, `chore/` or `docs/` branch from `development`.
- Before a merge: format, lint, type-check, tests, and a diff review. Then `git merge --no-ff` into `development`, so every unit stays visible in history.
- There is no remote yet. The workflow runs locally until one is chosen (see the open decisions in the implementation status doc).
