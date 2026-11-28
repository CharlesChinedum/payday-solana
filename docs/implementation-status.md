# Implementation status

Updated: 28 November 2026. A feature is only listed as complete when it has been tested against the real program or service it depends on.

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

## Next — Phase 1 (platform and organisation)

`initialize_platform`, `set_pause`, `create_organization` (PDA, vault authority, USDC ATA vault), `update_organization_status` and `transfer_organization_authority`, each on its own branch, with LiteSVM instruction tests. The threat model (`docs/security/threat-model.md`) is written before the financial instructions.

## Blocked

None.

## Open decisions (need the owner)

1. **Devnet settlement mint** (risk R7): Circle devnet USDC, or a Payday-controlled 6-decimal test mint with an in-app faucet. Needed before `initialize_platform` on Devnet, because the mint cannot be changed afterwards.
2. **Remote repository**: push this rewrite to `charleschinedum/payday` (which holds the live NEAR version), or to a new repository. Until then CI has not run on GitHub.

## Outstanding tests

All financial behaviour: no instruction exists yet. API and Postgres integration against a real database (the Docker daemon is not running on the dev machine).

## Known issues

- The Docker daemon is not running, so the API has not yet connected to a real PostgreSQL. `/health` has only been seen in its "database down" state.
- The global active Solana CLI is 2.1.21. Builds work because `scripts/env.sh` selects 2.3.13. `anchor build` run by hand (without the script) fails.

## Security limitations

No financial code exists yet. The sponsor has no sponsorship route and holds no key.
