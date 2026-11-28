# @payday/sponsor

The fee-payer service. It lets employees withdraw without holding SOL. It co-signs a transaction the employee has already signed, as fee payer only. It never holds authority over anyone's USDC.

It is a separate process from the API, so the fee-payer key shares memory with nothing else.

Phase 0 has validated configuration, a kill switch (`SPONSOR_ENABLED`, off by default) and `GET /health`. The sponsorship route arrives in Phase 11. It checks, in order: the instruction allowlist, the employee's signature, a simulation, then the budget (per-wallet and per-IP limits, a daily cap, a SOL reserve). Only then does it sign as fee payer.

```bash
cp .env.example .env
pnpm --filter @payday/sponsor dev
```
