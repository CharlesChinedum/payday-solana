# Devnet release and demo

| | |
|---|---|
| Program | `5pgGKjLiJMAmp4LEKfSoHagmEsrxWtC3FqWxmN4pCrAi` |
| Upgrade and platform authority | `AHsm3hH5Ti7Y7f4bUshi2vKupyfRCZ8LUgwFKcxp9cyy` (a single key; threat T-25) |
| Settlement mint | Circle devnet USDC `4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU` (ADR-0009) |

The deployment status and transaction signatures are recorded in [implementation-status.md](../implementation-status.md).

## Deploy (maintainers)

```bash
pnpm program:build
source scripts/env.sh
solana program deploy target/deploy/payday.so \
  --program-id keys/payday-program-keypair.json \
  --keypair ~/.config/solana/id.json -u devnet --use-rpc
node scripts/devnet/initialize-platform.mjs     # one-shot, upgrade authority only
```

Deploying needs about 6.4 SOL at the peak: the program account plus a temporary buffer of the same size. The buffer is refunded afterwards. Later upgrades only need the buffer.

## Run the web app against Devnet

```bash
pnpm install
pnpm build                          # builds the shared packages the web app imports
cp apps/web/.env.example apps/web/.env.local
pnpm --filter @payday/web dev       # http://localhost:3000
```

The public Devnet RPC rate-limits and may refuse `getProgramAccounts`. For a smooth demo, set `NEXT_PUBLIC_SOLANA_RPC_URL` to a dedicated Devnet RPC.

## Demo script

1. **Employer.** In Phantom or Solflare (set to Devnet), use a wallet with some devnet SOL and Circle devnet USDC from faucet.circle.com. Open `/employer`, connect, and create an organisation.
2. Create a stream for the employee's wallet address.
3. Fund a tranche, for example 10 USDC with the **10 minutes** preset. Watch the vault balance and the funded total update after confirmation. The Explorer link shows the `TrancheFunded` transaction.
4. **Employee.** Switch to the employee's wallet. It needs a little SOL for fees until sponsorship (Phase 11) exists. Open `/employee`: the earnings ticker climbs every second. It is labelled as a live estimate, and the program has the final word.
5. Press **Withdraw max**. The app sends an exact computed amount and creates the employee's USDC account if needed. The balance arrives after confirmation.
6. Optional: run the API with `INDEXER_ENABLED=true` (see [local-development.md](local-development.md) and the API section of [environment-variables.md](environment-variables.md)). Then `GET /employees/<wallet>/events` lists the same history from indexed events.

## Not in this release

- Cancellation and refunds (Phase 5). Until they exist, an employer cannot recover unearned funds from a vault.
- Transaction sponsorship (Phase 11).
- Sign-in, payroll runs and payslips in the API.
