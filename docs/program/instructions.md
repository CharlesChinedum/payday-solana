# Program instructions

Source: [`programs/payday/src/instructions/`](../../programs/payday/src/instructions). "Event" means an `emit_cpi!` event (ADR-0006). "Pause" means `PlatformConfig.paused`. Each instruction links to its tests under `programs/payday/tests/`.

## Implemented (Phase 1)

### `initialize_platform()`

Pins the settlement mint and token program for the deployment. One-shot.

| Account | Constraint |
|---|---|
| `authority` (signer, payer) | Must equal the program's `ProgramData.upgrade_authority_address` (ADR-0011) |
| `platform_config` | `init`, seeds `["platform_config"]` |
| `program`, `program_data` | `program.programdata_address() == program_data` |
| `usdc_mint` | An SPL Token mint with exactly 6 decimals (`InvalidMint`) |
| `token_program` | SPL Token (`Program<Token>`) |

The brief lists the mint and token program as arguments. They are passed as accounts instead, so the program can check that the mint really exists, is owned by SPL Token and has 6 decimals. A second call fails because the PDA already exists. The runtime reports this as "account already in use", not as `PlatformAlreadyInitialized`. The SDK maps it to the same user-facing message. Tests: `tests/platform.rs`.

### `set_pause(paused: bool)`

Platform authority only (`Unauthorized`). Blocks `create_organization`, `create_stream` and `fund_tranche`. Never blocks withdrawals, cancellations, refunds, status changes or transfers (ADR-0008). Event: `PlatformPauseChanged`. Tests: `tests/platform.rs`.

### `create_organization(organization_id: u64)`

| Account | Constraint |
|---|---|
| `authority` (signer, payer) | Becomes both `creator` and `authority` |
| `platform_config` | Not paused (`PlatformPaused`) |
| `organization` | `init`, seeds `["organization", authority, organization_id LE]` |
| `vault_authority` | Seeds `["vault_authority", organization]`. Holds no data |
| `vault` | `init_if_needed` ATA(vault_authority, usdc_mint) (threat T-26) |
| `usdc_mint` | `== platform_config.usdc_mint` (`InvalidMint`) |
| `token_program` | `== platform_config.token_program` (`InvalidTokenProgram`) |

Event: `OrganizationCreated`. Tests: `tests/organization.rs`.

### `update_organization_status(active: bool)`

The current authority (`has_one`, `Unauthorized`). The PDA is re-derived from `creator`. Not paused-gated. Deactivation blocks new streams and funding. It never blocks withdrawals, cancellations or refunds. Event: `OrganizationStatusChanged`. Tests: `tests/organization_governance.rs`.

### `transfer_organization_authority()`

The current `authority` and the `new_authority` both sign (ADR-0010). `creator`, and therefore the organisation's address, never changes (ADR-0004). Not paused-gated. Event: `OrganizationAuthorityTransferred`. Tests: `tests/organization_governance.rs`.

## Implemented (Phase 2)

### `create_stream(employee: Pubkey)`

Opens one compensation relationship. The stream ID is `organization.next_stream_id`, which then increases by one (ADR-0007).

| Account | Constraint |
|---|---|
| `authority` (signer, payer) | `organization.authority` (`has_one`, `Unauthorized`) |
| `platform_config` | Not paused (`PlatformPaused`) |
| `organization` | Re-derived from `creator`. Active (`OrganizationInactive`) |
| `stream` | `init`, seeds `["stream", organization, next_stream_id LE]`. Any other address fails with `ConstraintSeeds` |

`employee` is an argument, as in the brief. It cannot be the default key or one of Payday's own accounts (the organisation, its vault, the vault authority, the platform config), because none of those can ever sign a withdrawal (`InvalidEmployee`). Any other key is accepted, including the organisation's own authority and PDAs of other programs such as a multisig vault. Two transactions racing for the same ID cannot both land: the loser fails and is retried with the next ID. Event: `StreamCreated`. Tests: `tests/stream.rs`.

## Implemented (Phase 3)

### `fund_tranche(amount: u64, start_time: i64, end_time: i64)`

Moves `amount` USDC into the organisation vault and creates the stream's next tranche in the same instruction. If any step fails, nothing changes: no transfer without a tranche, and no tranche without a transfer.

| Account | Constraint |
|---|---|
| `authority` (signer, payer) | `organization.authority` (`Unauthorized`) |
| `platform_config` | Not paused (`PlatformPaused`) |
| `organization` | Re-derived from `creator`. Active (`OrganizationInactive`). `organization.vault == vault` (`InvalidTokenAccount`) |
| `stream` | Seeds `["stream", organization, stream_id LE]` and `has_one = organization`. A stream of another organisation fails with `ConstraintSeeds` |
| `tranche` | `init`, seeds `["tranche", stream, next_tranche_index LE]`. A second funding of the same index fails as "already in use" (threat T-07) |
| `source` | Holds `usdc_mint` (`InvalidMint`). Owned by `authority` itself, not merely delegated (`InvalidTokenAccount`). This also rules out the vault as its own source |
| `vault` | Holds `usdc_mint` (`InvalidMint`) |
| `usdc_mint` | `== platform_config.usdc_mint` (`InvalidMint`) |
| `token_program` | SPL Token, `== platform_config.token_program`. Token-2022 fails with `InvalidProgramId` |

Order inside the handler:
1. The schedule rules ([accounting-model.md §4](accounting-model.md#4-tranche-schedule-rules-adr-0012)): stream not cancelled, amount, times, duration, start window, no overlap.
2. `source.amount ≥ amount` (`InsufficientFunds`).
3. `transfer_checked` with the mint's decimals.
4. Write the tranche, then `stream.next_tranche_index += 1`, `stream.last_tranche_end_time = end_time`, and `organization.total_funded += amount` (overflow is `ArithmeticOverflow`).
5. Reload the vault. Check it received exactly `amount` (`AccountingInvariantViolation`) and still backs every obligation (`InsufficientVaultBacking`).

Event: `TrancheFunded`. About 45,000 compute units; a test fails above 60,000, because payroll runs pack several fundings into one transaction. Tests: `tests/funding.rs`.

## Implemented (Phase 4)

### `withdraw(amount: u64)`

The employee withdraws part or all of what they have earned on one tranche.

| Account | Constraint |
|---|---|
| `employee` (signer) | `== stream.employee == tranche.employee` (`InvalidEmployee`). Need not pay the fee: any fee payer works, but only the employee's signature authorises the withdrawal |
| `organization` | Re-derived from `creator`. `organization.vault == vault` (`InvalidTokenAccount`). Its status is not checked |
| `stream` | Seeds from the organisation, and `has_one` organisation and employee |
| `tranche` | Seeds `["tranche", stream, tranche_index LE]`, and `has_one` stream, organisation and employee |
| `vault_authority` | Seeds `["vault_authority", organization]` with the stored bump. Signs the transfer |
| `destination` | USDC (`InvalidDestination`), owned by the employee (`InvalidDestination`). The vault is never a valid destination |
| `usdc_mint`, `token_program` | As pinned in `platform_config` |

Handler steps:
1. Require `amount > 0` (`InvalidAmount`).
2. Require `amount ≤ C(now)` (`InsufficientVestedBalance`), with vesting frozen at the effective end (ADR-0005).
3. `transfer_checked` from the vault, signed by the vault authority.
4. `tranche.withdrawn += amount` and `organization.total_withdrawn += amount`.
5. Reload the vault. Check it lost exactly `amount` and still backs every obligation.

Not blocked by the platform pause, organisation deactivation or cancellation (ADR-0008). Event: `WithdrawalCompleted`. About 45,000 compute units. Tests: `tests/withdrawal.rs`.

There is no `withdraw_batch` (ADR-0013). Several `withdraw` instructions in one transaction do the same job, atomically.

## Planned

| Phase | Instructions |
|---|---|
| 5 | `cancel_stream`, `cancel_tranche`, `refund_cancelled_tranche` |
