# Local development

## Requirements

| Tool | Version | Notes |
|---|---|---|
| Node | 24 (`.nvmrc`) | |
| pnpm | 11.25 (`packageManager`) | `corepack enable` picks it up |
| Rust | 1.91.1 (`rust-toolchain.toml`) | rustup installs it on first use |
| Agave / Solana CLI | 2.3.13 | `agave-install init 2.3.13`, or keep another release active and let `scripts/env.sh` find 2.3.13 under `~/.local/share/solana/install/releases/` |
| Solana platform-tools | v1.54 | Downloaded by `cargo build-sbf --tools-version v1.54` on first build |
| Anchor CLI | 0.32.1 | `avm install 0.32.1 && avm use 0.32.1` |
| Docker | any recent | For PostgreSQL |

## First run

```bash
pnpm install
pnpm build                      # shared packages first, then the apps
pnpm program:build              # on-chain .so, IDL and TS types into target/
```

The program ID keypair lives in `keys/payday-program-keypair.json`, which git ignores. Without it, a build still works, but `cargo build-sbf` creates a throwaway keypair whose address does not match `declare_id!`. That is fine for tests and wrong for deployment.

## Everyday commands

| Task | Command |
|---|---|
| All TypeScript checks | `pnpm format:check && pnpm typecheck && pnpm lint && pnpm test` |
| Program lint | `pnpm program:lint` (rustfmt check, clippy `-D warnings`) |
| Program build and tests | `pnpm program:test` |
| Web app | `pnpm --filter @payday/web dev` (copy `apps/web/.env.example` to `.env.local` first) |
| API | `pnpm db:up`, then `pnpm --filter @payday/api start:dev` (copy `apps/api/.env.example` to `.env` and set `AUTH_SECRET`) |
| Sponsor | `pnpm --filter @payday/sponsor dev` (copy `apps/sponsor/.env.example` to `.env`) |

## Why the toolchain wrapper exists

The default platform-tools shipped with Agave 2.1 (cargo 1.79) and 2.3 (v1.48, cargo 1.84) cannot parse crates that now require `edition2024`. `scripts/env.sh` puts Agave 2.3.13 first on `PATH`. `scripts/program.sh` builds with `--tools-version v1.54` (Rust 1.89) and then runs `anchor idl build` separately with the host toolchain, because `anchor build -- <args>` forwards the build arguments to the IDL step too. See ADR-0001.

## Git workflow

```bash
git checkout development && git pull           # once a remote exists
git checkout -b feature/<short-name>
# ...change, then run the checks above...
git checkout development
git merge --no-ff feature/<short-name>
```

Branch prefixes: `feature/`, `fix/`, `chore/`, `docs/`. `main` only takes reviewed merges from `development`.
