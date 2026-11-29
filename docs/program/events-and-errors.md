# Events and errors

## Events

Every event is emitted with `emit_cpi!` (ADR-0006). In a transaction it appears as an inner instruction to the Payday program whose data is `EVENT_IX_TAG_LE` (`e445a52e51cb9a1d`), then the event's 8-byte Anchor discriminator, then the Borsh-encoded body. The indexer keys each event by `signature + instruction_index + event_index`.

Schemas are in [`programs/payday/src/events.rs`](../../programs/payday/src/events.rs) and in the IDL. A breaking change ships as a new event type (for example `TrancheFundedV2`), never as an edit to an existing one.

| Event | Emitted by | Since |
|---|---|---|
| `PlatformPauseChanged` | `set_pause` | Phase 1 |
| `OrganizationCreated` | `create_organization` | Phase 1 |
| `OrganizationStatusChanged` | `update_organization_status` | Phase 1 |
| `OrganizationAuthorityTransferred` | `transfer_organization_authority` | Phase 1 |
| `StreamCreated`, `StreamCancelled` | stream instructions | Phase 2, 5 |
| `TrancheFunded` | `fund_tranche` | Phase 3 |
| `WithdrawalCompleted` | `withdraw` | Phase 4 |
| `TrancheCancelled`, `RefundCompleted` | cancellation and refunds | Phase 5 |

## Errors

Payday errors are Anchor custom errors: code `6000 + index` in [`errors.rs`](../../programs/payday/src/errors.rs). Code 6000 is `Unauthorized`, and the rest follow in declaration order. Variants are only ever appended, so existing codes stay stable.

Some failures come from Anchor or the runtime, not from Payday:

| Situation | What is reported |
|---|---|
| A PDA that already exists (second `initialize_platform`, reused organisation ID) | System program: "account already in use" |
| A PDA derived from the wrong seeds | Anchor `ConstraintSeeds` (2006) |
| A missing required signature | Anchor `AccountNotSigner` (3010) |
| An account that is not initialised or not owned by the program | Anchor `AccountNotInitialized` (3012) or `AccountOwnedByWrongProgram` (3007) |
| A wrong program account (for example Token-2022 where SPL Token is required) | Anchor `InvalidProgramId` (3008) |

The SDK (Phase 6) translates both Payday and Anchor codes into user-facing messages.
