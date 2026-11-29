# Architecture decisions

Fixed decisions from the brief (§5) are not repeated here. This file records decisions made during implementation, and every deviation from the brief, with the reason. Status values: **Accepted**, **Proposed** (not yet relied on), **Superseded**.

## ADR-0001 Toolchain pins — Accepted

- Anchor CLI 0.32.1. `anchor-lang` and `anchor-spl` 0.32.x (0.32.3 in the lockfile). The `token_2022` feature of `anchor-spl` is enabled only for the IDL build, which needs it to compile, and is never used by program code.
- Agave 2.3.13 `cargo build-sbf` with `--tools-version v1.54` (Rust 1.89). The default platform-tools for 2.1.21 (cargo 1.79) and for 2.3.13 (v1.48, cargo 1.84) cannot parse current crates, which need `edition2024`. `scripts/env.sh` puts 2.3.13 first on `PATH` without changing the global release.
- SPL Token (classic) only. Token-2022 is out of scope (brief §5).
- Node 24, pnpm 11, TypeScript strict.

## ADR-0002 Monorepo layout — Accepted

The brief's layout (§6) with pnpm and Cargo workspaces. `apps/sponsor` is a separate deployable, so the fee-payer key never shares a process with the API.

## ADR-0003 Integer money everywhere — Accepted

On-chain amounts are `u64` base units (6 decimals), with `u128` intermediates and checked arithmetic. TypeScript uses `bigint`. The database uses `Decimal(20,0)` or `BigInt` base units. A JavaScript `number` is never used for money.

## ADR-0004 Organisation PDA seeded by an immutable creator — Accepted (deviation)

**Brief:** `["organization", authority, organization_id]`.

**Problem:** the brief also requires `transfer_organization_authority`. If `authority` is a seed, then after a transfer the PDA no longer matches `["organization", new_authority, id]`. Every instruction that re-derives it with `seeds = [.., organization.authority, ..]` would fail.

**Decision:** add `creator: Pubkey`, set once at creation and never changed, and seed with it: `["organization", creator, organization_id]`. `authority` stays the mutable owner and is checked with `has_one = authority`. At creation `creator == authority`, so the derivation clients use for a new organisation is exactly the brief's.

## ADR-0005 Vesting under cancellation — Accepted

`V(t) = vest(A, S, E, min(t, effective_end))`, where `effective_end = min(E, tranche.cancelled_at?, stream.cancelled_at?)`. The original `(S, E)` sets the rate. Cancelling freezes accrual and never re-scales it. So `V` is monotonic and identical to the uncancelled schedule up to the cancellation instant. This is what "a cancellation must never erase compensation already earned" (brief §8.3) requires.

## ADR-0006 Events via `emit_cpi!` — Accepted

Anchor `emit!` writes to program logs, which RPC truncates. `emit_cpi!` records the event as self-CPI instruction data in the transaction's inner instructions, which are not truncated. The cost is one extra account (`event_authority`) plus the program account, and a little compute, on each emitting instruction. The indexer decodes inner instructions: `EVENT_IX_TAG_LE`, then the 8-byte event discriminator, then the Borsh body. Confirmed in Phase 1: `set_pause` tests decode `PlatformPauseChanged` this way from LiteSVM inner instructions.

## ADR-0007 IDs are sequenced on-chain — Accepted

`stream_id = organization.next_stream_id` and `tranche_index = stream.next_tranche_index` at the time of the instruction. The PDA `init` constraint makes duplicates impossible. Two transactions in flight that target the same next ID cannot both land: one fails and is retried. `organization_id` is chosen by the client. Uniqueness per creator comes from the PDA.

## ADR-0008 Pause and deactivation scope — Accepted

| Action | Platform paused | Organisation inactive | Stream cancelled |
|---|---|---|---|
| `create_organization` | blocked | — | — |
| `create_stream` | blocked | blocked | — |
| `fund_tranche` | blocked | blocked | blocked |
| `withdraw` | allowed | allowed | allowed (earned only) |
| `cancel_stream` / `cancel_tranche` | allowed | allowed | — |
| `refund_cancelled_tranche` | allowed | allowed | allowed |

No emergency settlement freeze is implemented (brief §7.1).

## ADR-0009 Devnet settlement mint: Circle devnet USDC — Accepted

Decided by the project owner on 28 November 2026.

- Mint: `4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU`. Checked on Devnet the same day: owned by the classic SPL Token program, 6 decimals, initialised.
- `initialize_platform` on Devnet pins this mint. It cannot be changed afterwards.
- Funding comes from Circle's faucet (faucet.circle.com), which gives small amounts per request. Demo tranches are sized to fit. There is no in-app faucet.
- Local and LiteSVM tests create their own 6-decimal mint. The program checks against whatever `PlatformConfig.usdc_mint` holds, never against a hard-coded address.
- The mint has a freeze authority held by Circle, as mainnet USDC does. The issuer can freeze the vault or an employee's token account. The program cannot prevent this, so it is recorded as an issuer risk in the threat model.

## ADR-0010 Ownership transfer needs both signatures — Accepted

`transfer_organization_authority` requires the current authority **and** the new authority to sign the same transaction. A single-signer transfer to a mistyped or unowned key would make every unearned balance in the vault unrecoverable, because only the authority can refund. Requiring both signatures rules that out with no extra on-chain state. A two-step propose-and-accept flow would need a `pending_authority` field. A multisig or PDA can still become the authority by signing through its own execution path. Employees are unaffected either way: withdrawals never need the authority.

## ADR-0011 Initialisation gated by the program's upgrade authority — Accepted

`initialize_platform` reads the program's `ProgramData` account and requires the signer to be its `upgrade_authority_address`. Without this, anyone watching the deployment could initialise first and pin a mint of their choice (threat T-19). The `platform_config` PDA makes initialisation one-shot.

## ADR-0012 Tranche schedule bounds — Accepted

Brief §8.2 requires "valid duration" and "valid timestamp boundaries" without numbers. `fund_tranche` enforces:

- **Duration** `E − S` between 60 seconds and 4 years (126,230,400 seconds). The floor stops degenerate schedules. 60 seconds still allows short demo tranches. The ceiling stops a typo (milliseconds instead of seconds, say) from locking funds for centuries.
- **Start** within 366 days of `now` in either direction. Backdating covers a payroll run that is funded a few days after the period began. Funding ahead covers prepaying a contract. Further out than that is far more likely to be a mistake than an intention.
- **No overlap**: `S ≥ stream.last_tranche_end_time`, so back-to-back tranches are fine.
- `S > 0`, so `0` is never a real start time.

These are `#[constant]`s in the program, so they appear in the IDL and the SDK reads them from there instead of copying them. Changing them is a program upgrade and does not affect tranches already funded.

## ADR-0013 No `withdraw_batch` instruction — Accepted

Brief §9 makes `withdraw_batch` optional and says to defer it unless it is safely achievable. Several `withdraw` instructions in one transaction already give a bounded, atomic batch. They are bounded by Solana's transaction size and compute limits rather than by new program code, and there is no extra on-chain loop or account list to validate. `several_withdrawals_in_one_transaction_are_atomic` proves that one failing withdrawal reverts the others. The sponsor allowlist (threat S-01) therefore admits one or more `withdraw` instructions, and nothing else from Payday.
