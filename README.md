# Payday

**Continuous Payroll on Solana.**

Organisations fund compensation streams in USDC. Employees watch their earnings accrue and withdraw what they have earned whenever they want. Employers keep control of everything not yet earned. The Solana program enforces both rules, not the app.

> Status: Phase 3 done on the program side. Employers can create organisations and streams and fund tranches with USDC into a program-owned vault. Withdrawals (Phase 4) and cancellations and refunds (Phase 5) are not built yet, and nothing is deployed to Devnet. See [docs/implementation-status.md](docs/implementation-status.md).

## Layout

| Path | What |
|---|---|
| `programs/payday` | Anchor program: the financial source of truth |
| `packages/sdk` | Shared TypeScript SDK (money helpers now; PDAs, instructions and vesting from Phase 6) |
| `packages/validation` | Zod schemas shared across apps |
| `packages/config` | Shared ESLint config and environment loading |
| `apps/web` | Next.js app: landing page, employer and employee dashboards |
| `apps/api` | NestJS API, PostgreSQL through Prisma, indexer |
| `apps/sponsor` | Fee-payer service for SOL-free withdrawals |
| `docs/` | Architecture, decisions, program, security and deployment docs |

## Quick start

```bash
pnpm install
pnpm build
pnpm program:build
pnpm test && pnpm program:test
```

Requirements and the full guide: [docs/deployment/local-development.md](docs/deployment/local-development.md). Design and decisions: [docs/architecture/](docs/architecture/).
