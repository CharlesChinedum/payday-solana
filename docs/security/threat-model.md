# Threat model

Written on 28 November 2026, before any financial instruction exists. Each threat names the control that answers it and the test that proves the control. The **Status** column says whether that test exists yet. This document is updated in the same branch as the code it describes.

## 1. Assets

| Asset | Where it lives | Who may move it |
|---|---|---|
| Earned, unwithdrawn compensation `C(t)` | Organisation vault | The employee only, by signing `withdraw` |
| Unearned compensation `U(t)` | Organisation vault | The organisation authority only, after a cancellation, via `refund_cancelled_tranche` |
| Organisation control (create streams, fund, cancel, refund) | `Organization.authority` | The current authority |
| Platform pause | `PlatformConfig.authority` | The platform authority. It can never move funds |
| Program code | Upgrade authority | The deployer on Devnet. Must be a multisig before mainnet |
| Sponsor SOL | Fee-payer keypair in `apps/sponsor` | Spent only on allowlisted Payday transactions |
| Sessions and application data | API and PostgreSQL | Never authoritative for balances |

## 2. Actors

- **Employer**: the organisation authority. May be malicious towards employees, for example by trying to claw back earned pay.
- **Employee**: a stream's `employee` key. May try to take unearned pay.
- **Anonymous attacker**: submits arbitrary transactions and requests.
- **Platform authority**: the deployment key. Trusted to pause, but not to touch funds.
- **Sponsor operator, backend and RPC**: infrastructure. A compromise of any of these must not move funds.
- **Issuer (Circle)**: holds mint and freeze authority over USDC (ADR-0009).

## 3. Trust boundaries

1. **Program ↔ everything else.** Every financial rule is enforced on-chain. Clients, the API and the sponsor only prepare transactions.
2. **Signer boundary.** An instruction acts for exactly the keys that signed it. The sponsor's fee-payer signature authorises fees and nothing else.
3. **API ↔ chain.** The database is a projection rebuilt from transactions and accounts. A wrong row can mislead a screen but cannot move money.
4. **Browser ↔ API.** Wallet ownership is proven by a signature over a single-use challenge, never by an address the client sends.

## 4. On-chain threats

| ID | Threat | Control | Test | Status |
|---|---|---|---|---|
| T-01 | Someone other than the owner acts for an organisation | `Signer` plus `has_one = authority` on every organisation-level instruction | Wrong signer rejected for each instruction | Platform, organisation and `create_stream` **done**; Phase 3–5 |
| T-02 | Forged employee withdraws | `withdraw` requires `employee: Signer`, and `employee == stream.employee == tranche.employee` | Other signer, and the sponsor alone, both rejected | Phase 4 |
| T-03 | PDA substitution (an attacker-made account with the same layout) | Anchor discriminators, `seeds` plus `bump` on every PDA, and `has_one` links: tranche → stream → organisation | Substituted organisation, stream, tranche and vault each rejected | Phase 1–5 |
| T-04 | Wrong mint (a worthless token passed off as USDC) | Mint must equal `PlatformConfig.usdc_mint`. Decimals are checked to be 6 at initialisation. Every token account is constrained to that mint | Foreign mint rejected for funding, vault, withdrawal destination and refund destination | Organisation and funding **done**; Phase 4–5 |
| T-05 | Wrong or fake token program | `Program<Token>` (address-checked), and equal to `PlatformConfig.token_program` | Token-2022 and arbitrary program IDs rejected | **Done** |
| T-06 | Malicious token accounts: someone else's account as source, or a destination the employee does not own | `Account<TokenAccount>` checks token-program ownership. The funding source must be owned by the authority. The withdrawal destination must be owned by the employee. The refund destination must be owned by the organisation authority. The vault must equal both `organization.vault` and ATA(vault authority, mint) | Each wrong owner and wrong account rejected | Funding source and vault **done**; Phase 4–5 |
| T-07 | Same tranche funded twice, or its amount changed | The tranche PDA is `init` at `stream.next_tranche_index`. `amount` is written once. No instruction changes it | Re-init fails, and indices increase | **Done** |
| T-08 | Withdrawing twice the same earnings | Claimable is recomputed as `V − W` in each call, and `withdrawn` is incremented in the same instruction as the transfer | Two withdrawals cannot exceed `V` | Phase 4 |
| T-09 | Refunding twice | Refundable is recomputed as `F − V(eff) − R` each call, and `refunded` is incremented atomically | A second refund transfers nothing | Phase 5 |
| T-10 | Arithmetic overflow or truncation | Checked arithmetic, `u128` intermediates, a checked `u128 → u64` conversion, and `overflow-checks = true` in release | Property tests at `u64::MAX` amounts and extreme timestamps; `create_stream` counter overflow | Utilities and `create_stream` **done**; per instruction in Phase 3–5 |
| T-11 | Vesting boundary errors: off-by-one at `S` or `E`, or rounding up | `V(t)` exactly as in brief §8.2, with floor division | Exact-second tests at `S−1`, `S`, `S+1`, `E−1`, `E`, `E+1`; monotonicity and `V ≤ A` as properties; TypeScript checked against the Rust vectors | Rust and shared vectors **done**; TypeScript Phase 6 |
| T-12 | Timestamp manipulation | Only `Clock::unix_timestamp` is ever "now". Client timestamps are only schedule parameters, and they are bounded (start, duration, horizon). Validator clock drift is bounded by consensus; the effect is seconds of accrual, never a bypass | Out-of-range schedules rejected (`utils::schedule`) | **Done** |
| T-13 | Overlapping tranches | `start_time ≥ stream.last_tranche_end_time`, then that field is updated to `end_time` | Overlap and back-to-back cases, plus a property test that accepted tranches never overlap | **Done** |
| T-14 | Vault insolvency | Every outflow is paired with its accounting update in one instruction. After each transfer the vault is reloaded and `vault.amount ≥ total_funded − total_withdrawn − total_refunded` is asserted (`InsufficientVaultBacking`). The vault authority is a PDA that only this program can sign for | Invariant checked after every instruction in randomized sequences | Model test and funding **done**; Phase 4–5 |
| T-15 | Cancellation used to erase earned pay | Vesting freezes at `min(E, cancelled_at…)` at the original rate (ADR-0005). `cancelled_at` comes from the clock, never from an argument, so it cannot be backdated | Cancel at random times: `C` is unchanged by the cancel | Phase 5 |
| T-16 | Employer recovers earned pay | The only employer outflow is a refund, capped at `U(t_eff)` | Brief §8.4 example, plus property tests | Phase 5 |
| T-17 | Employee takes unearned pay | `amount ≤ V(now) − W`, and `amount > 0` | Over-withdraw by one base unit rejected | Phase 4 |
| T-18 | Account re-initialisation or revival | Only Anchor `init`, with no `init_if_needed` on program accounts. No account closure in the MVP | Second `create_*` with the same seeds fails | **Done** |
| T-19 | Front-running `initialize_platform` after deploy | Only the program's upgrade authority, read from its `ProgramData` account, can initialise. The PDA makes it one-shot | A non-upgrade-authority signer is rejected | **Done** |
| T-20 | Platform authority overreach | The platform authority can only toggle `paused`. Pause never blocks withdrawals, cancels or refunds (ADR-0008). The mint and token program cannot change after initialisation | Withdraw and refund still succeed while paused | Phase 1, 4, 5 |
| T-21 | Organisation lost through a mistyped new owner | `transfer_organization_authority` requires the new authority to sign too (ADR-0010) | A transfer without the new owner's signature is rejected | **Done** |
| T-22 | Organisation ID squatting | The organisation PDA is seeded by the creator, so one creator cannot take another's IDs | Two creators using the same ID both succeed | **Done** |
| T-27 | Stream paid to a key that can never sign (default key, or one of the organisation's own PDAs), locking earned pay | `create_stream` rejects those keys (`InvalidEmployee`) | `rejects_employee_keys_that_can_never_sign` (mutation-checked) | **Done** |
| T-23 | Spam streams in an employee's list | Rent is paid by the employer creating them. Clients show only funded streams from organisations the employee recognises; the indexer flags unknown organisations | UI and indexer filtering | Phase 9–10 |
| T-26 | Front-running the vault ATA to block an organisation ID (anyone can create an ATA for any owner) | The vault uses `init_if_needed`. That is safe for an ATA: its address fixes owner and mint, and only the PDA owner could ever set a delegate or close authority. Program accounts stay plain `init` | `a_front_run_vault_does_not_block_the_organization` (mutation-checked) | **Done** |
| T-24 | Issuer freezes the vault or an employee's token account | Not preventable by the program. Documented. Withdrawals fail visibly rather than silently | — | Known limitation |
| T-25 | A malicious upgrade replaces the program | The upgrade authority is total trust. Devnet: the deployer. Mainnet: a multisig with a timelock, and verifiable builds | — | Known limitation |

## 5. Sponsor threats

| ID | Threat | Control |
|---|---|---|
| S-01 | Asked to sign an arbitrary transaction | Decode the message and allow only: ComputeBudget (with bounded limits), the Payday `withdraw` instruction (and `withdraw_batch` if it ships), and ATA `create_idempotent` for the employee's own USDC account. Anything else is refused. The program ID must equal the configured one |
| S-02 | Fee payer reused inside an instruction (a System transfer from the fee payer, or the fee payer as an account) | Refuse if the fee-payer key appears in any instruction's accounts, except as the funding account of the single allowed ATA creation |
| S-03 | Withdrawal on someone's behalf | The employee's signature must already be present and valid for the exact message. The program also requires it (T-02) |
| S-04 | Draining SOL with failing transactions | Simulate before signing. Refuse oversize messages. Per-wallet and per-IP limits plus a daily cap, all kept in shared storage rather than per instance (NEAR AUDIT H-04). A SOL reserve floor. A kill switch |
| S-05 | ATA rent farming (create, close, reclaim the rent) | At most one sponsored ATA creation per wallet, recorded persistently |
| S-06 | Replay | A recent blockhash and a signature-keyed idempotency record: one submission per signature |

## 6. Backend and frontend threats

| ID | Threat | Control |
|---|---|---|
| B-01 | Indexer double-counts or misses events | Idempotency key `signature + instruction_index + event_index`. Only finalized or confirmed successful transactions count. Periodic reconciliation against account state. Backfill from the last processed signature on restart |
| B-02 | Database trusted for balances | Balances shown to users come from chain accounts or reconciled projections. Payslips are derived from indexed on-chain events, never from editable rows |
| B-03 | Wallet impersonation at sign-in | Sign-in-with-Solana challenge: single-use nonce, expiry, domain and URI bound. The address comes only from the verified signature |
| B-04 | Session theft or CSRF | httpOnly, Secure, SameSite cookies. Origin checks on state-changing routes. Short session lifetime and rotation |
| B-05 | Compromised API credentials or database | The API holds no key with program authority. The worst case is misleading screens, which reconciliation detects |
| B-06 | Malicious CSV upload | Size and row limits. A strict parser that refuses commas in amounts (as the NEAR app did). Addresses validated. Formula-prefix escaping (`=`, `+`, `-`, `@`) on every CSV export |
| B-07 | Duplicate payroll funding on retry | Each run item records its target tranche PDA. A retry checks chain state first. The `init` constraint makes a double fund fail on-chain anyway (R8) |
| F-01 | XSS leading to a malicious transaction being signed | Nonce-based CSP, no `dangerouslySetInnerHTML`. Instructions are built by the SDK, and the wallet shows its own simulation |
| F-02 | Displayed balance mistaken for a confirmed one | A live estimate is labelled as such. Withdrawal maximums come from chain time (R3). The program has the final word |
