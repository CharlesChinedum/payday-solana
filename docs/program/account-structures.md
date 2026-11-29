# Program account structures

Source: [`programs/payday/src/state/`](../../programs/payday/src/state). Program ID (localnet and devnet): `5pgGKjLiJMAmp4LEKfSoHagmEsrxWtC3FqWxmN4pCrAi`.

Every account is an Anchor account with an 8-byte discriminator, sized with `InitSpace`. All amounts are `u64` USDC base units (6 decimals). All times are `i64` Unix seconds from the Solana `Clock` sysvar.

| Account | Seeds | Created by | Notes |
|---|---|---|---|
| `PlatformConfig` | `["platform_config"]` | `initialize_platform` | One per deployment. Pins `usdc_mint` and `token_program`. `paused` gates creation and funding only (ADR-0008). |
| `Organization` | `["organization", creator, organization_id (u64 LE)]` | `create_organization` | `creator` never changes and seeds the PDA. `authority` is the transferable owner (ADR-0004). Holds aggregate `total_funded`, `total_withdrawn` and `total_refunded`, plus `next_stream_id`. |
| Vault authority | `["vault_authority", organization]` | (PDA only, no data) | Signs vault transfers. Its bump is stored as `Organization.vault_authority_bump`. |
| Vault | ATA(owner = vault authority, mint = `usdc_mint`) | `create_organization` | One shared USDC vault per organisation. Address stored in `Organization.vault`. |
| `Stream` | `["stream", organization, stream_id (u64 LE)]` | `create_stream` | One employment or compensation relationship. `last_tranche_end_time` enforces that tranches do not overlap. `cancelled_at` blocks new tranches and caps vesting. |
| `Tranche` | `["tranche", stream, tranche_index (u64 LE)]` | `fund_tranche` | One funded period. `amount` is immutable once funded. Tracks `withdrawn` and `refunded`. |

## Deviation from the brief

`Organization` adds `creator` (PDA seed) and `vault_authority_bump`. The reason is in ADR-0004 in [architecture-decisions.md](../architecture/architecture-decisions.md).

## Outstanding balances

Per tranche: `O = amount − withdrawn − refunded`. Per organisation: `total_funded − total_withdrawn − total_refunded`, which must never exceed the vault balance. The full model is in [accounting-model.md](accounting-model.md).
