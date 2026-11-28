# Implementation status

Updated: 28 November 2026. A feature is only listed as complete when it has been tested against the real program or service it depends on.

## Completed

| Item | Branch | Verified by |
|---|---|---|
| Original repository assessed | `docs/initial-assessment` | [initial-assessment.md](architecture/initial-assessment.md) |

## In progress

| Item | Branch |
|---|---|
| Phase 0: monorepo, toolchain, scaffolds, CI | `chore/*` |

## Blocked

None.

## Open decisions (need the owner)

1. **Devnet settlement mint** (risk R7): Circle devnet USDC, or a Payday-controlled 6-decimal test mint with an in-app faucet. Needed before `initialize_platform` on Devnet, because the mint cannot be changed afterwards.
2. **Remote repository**: push this rewrite to `charleschinedum/payday` (which holds the live NEAR version), or to a new repository.

## Outstanding tests

All program, SDK, API, web and end-to-end suites. Nothing financial is implemented yet.

## Known issues

- Docker daemon not running on the dev machine. Needed for local PostgreSQL.

## Security limitations

None yet: no financial code exists.
