# @payday/web

Next.js app: the landing page and the employer and employee dashboards.

```bash
cp .env.example .env.local
pnpm --filter @payday/web dev
```

Configuration is validated in `src/lib/env.ts`; a missing or malformed variable fails the build.
