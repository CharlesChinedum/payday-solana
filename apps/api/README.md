# @payday/api

NestJS application and indexing service. PostgreSQL through Prisma 7 with the `pg` driver adapter.

```bash
pnpm db:up                              # from the repo root: Postgres in Docker
cp .env.example .env                    # then set AUTH_SECRET
pnpm --filter @payday/api db:migrate
pnpm --filter @payday/api start:dev     # http://localhost:4000/health
```

The environment is validated at startup (`src/config/env.ts`). The process refuses to start with every invalid variable listed, and values are never printed.

The database is a projection of on-chain state plus application metadata. It is never the authority for balances.
