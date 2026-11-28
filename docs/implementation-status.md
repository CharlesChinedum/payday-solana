# Implementation status

Updated: 28 November 2026 (Phase 1). A feature is only listed as complete when it has been tested against the real program or service it depends on.

## Completed — Phase 0 (repository and developer experience)

| Item | Branch | Verified by |
|---|---|---|
| Original repository assessed | `docs/initial-assessment` | [initial-assessment.md](architecture/initial-assessment.md) |
| Monorepo: pnpm and Cargo workspaces, Anchor config, toolchain scripts | `chore/monorepo-setup` | Prettier, `bash -n` |
| Anchor program scaffold: state, errors, events (no instructions) | `feature/anchor-program-scaffold` | `cargo build-sbf` → `payday.so`, IDL generated, rustfmt and clippy `-D warnings` clean |
| `@payday/config`, `@payday/sdk` (money), `@payday/validation` | `chore/shared-packages` | 42 tests passed. A lint rule rejecting `parseFloat` confirmed to fire |
| `apps/web`: Next.js 16, validated public env | `chore/web-app-scaffold` | 2 tests, typegen + tsc, ESLint, `next build` |
| `apps/api`: NestJS 12, Prisma 7 (pg adapter), validated env, `/health` | `chore/api-scaffold` | 4 tests, tsc, ESLint, `nest build`. Smoke run: 503 from `/health` with no database. Invalid env refuses to start |
| `apps/sponsor`: Fastify 5, kill switch, validated env, `/health` | `chore/sponsor-scaffold` | 5 tests, tsc, ESLint, build. Smoke run: 200 from `/health`. Enabling without a keypair refuses to start |
| CI workflow and Dependabot | `chore/configure-ci` | YAML parsed. Both jobs' commands pass locally. **Not yet run on GitHub** |
| Developer docs | `docs/phase-0-developer-guide` | [local-development.md](deployment/local-development.md), [environment-variables.md](deployment/environment-variables.md) |

## Completed — Phase 1 (platform and organisation, program side)

| Item | Branch | Verified by |
|---|---|---|
| Devnet mint decision (Circle devnet USDC) | `docs/devnet-usdc-mint` | Mint account read from Devnet: SPL Token, 6 decimals |
| Threat model | `docs/threat-model` | [threat-model.md](security/threat-model.md) |
| `initialize_platform` (upgrade-authority gated), `set_pause` | `feature/platform-config` | 6 LiteSVM tests; mutation-checked |
| `create_organization` with PDA-owned USDC vault | `feature/organization-vault` | 8 LiteSVM tests; front-run vault case mutation-checked |
| `update_organization_status`, `transfer_organization_authority` | `feature/organization-governance` | 6 LiteSVM tests |

21 program tests in total (`pnpm program:test`). rustfmt and clippy `-D warnings` are clean.

**Not yet done for the Phase 1 deliverable: deployment to Devnet.** The deployer wallet (`~/.config/solana/id.json`) holds 2 devnet SOL. The program's ProgramData alone needs about 1.74 SOL in rent, plus a temporary buffer of the same size while deploying, so roughly 4 SOL is needed. Deploying and initialising also fixes the platform authority to the deploying key.

## Next — Phase 2 (streams and tranches)

`create_stream`, the vesting and accounting utilities with unit and property tests, and tranche sequencing (no overlap). `docs/program/accounting-model.md`.

## Blocked

None.

## Open decisions (need the owner)

1. **Remote repository**: push this rewrite to `charleschinedum/payday` (which holds the live NEAR version), or to a new repository. Until then CI has not run on GitHub.

## Outstanding tests

All fund-moving behaviour (Phases 2–5). An end-to-end run on Devnet. API and Postgres integration against a real database (the Docker daemon is not running on the dev machine).

## Known issues

- The Docker daemon is not running, so the API has not yet connected to a real PostgreSQL. `/health` has only been seen in its "database down" state.
- The global active Solana CLI is 2.1.21. Builds work because `scripts/env.sh` selects 2.3.13. `anchor build` run by hand (without the script) fails.

## Security limitations

No instruction moves funds yet. The program upgrade authority is a single key (threat T-25). The sponsor has no sponsorship route and holds no key.
