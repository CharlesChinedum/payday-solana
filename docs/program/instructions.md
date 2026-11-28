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

Platform authority only (`Unauthorized`). Blocks `create_organization`, and from Phase 2 also `create_stream` and `fund_tranche`. Never blocks withdrawals, cancellations, refunds, status changes or transfers (ADR-0008). Event: `PlatformPauseChanged`. Tests: `tests/platform.rs`.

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

The current authority (`has_one`, `Unauthorized`). The PDA is re-derived from `creator`. Not paused-gated. Deactivation blocks new streams and funding from Phase 2. It never blocks withdrawals, cancellations or refunds. Event: `OrganizationStatusChanged`. Tests: `tests/organization_governance.rs`.

### `transfer_organization_authority()`

The current `authority` and the `new_authority` both sign (ADR-0010). `creator`, and therefore the organisation's address, never changes (ADR-0004). Not paused-gated. Event: `OrganizationAuthorityTransferred`. Tests: `tests/organization_governance.rs`.

## Planned

| Phase | Instructions |
|---|---|
| 2 | `create_stream`, plus the vesting and accounting utilities |
| 3 | `fund_tranche` |
| 4 | `withdraw` (`withdraw_batch` only if bounded and safe) |
| 5 | `cancel_stream`, `cancel_tranche`, `refund_cancelled_tranche` |
