# Payday

**Continuous Payroll on Solana.**

Organisations fund compensation streams in USDC. Employees watch their earnings accrue and withdraw what they have earned whenever they want. Employers keep control of everything not yet earned. The Solana program enforces both rules, not the app.

> Live app: https://payday-solana.vercel.app (Devnet; use Phantom or Solflare set to Devnet).
>
> Demo video: https://youtu.be/jbx49Inap5g
>
> Status: live on Devnet (program `5pgGKjLiJMAmp4LEKfSoHagmEsrxWtC3FqWxmN4pCrAi`, Circle devnet USDC). Employers fund streams and employees withdraw earned pay in the web app. Cancellation and refunds (Phase 5) and fee sponsorship (Phase 11) are not built yet. Demo steps are in [docs/deployment/devnet.md](docs/deployment/devnet.md). Full status is in [docs/implementation-status.md](docs/implementation-status.md).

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
