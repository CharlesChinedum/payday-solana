# Environment variables

Each app validates its own environment with Zod when it starts (`@payday/config` `loadEnv`). An invalid configuration stops the process and lists every bad variable by name. Values are never printed. Each app has a `.env.example` with safe defaults. Real `.env*` files are ignored by git.

## Web (`apps/web`, browser-visible)

| Variable | Required | Default | Purpose |
|---|---|---|---|
| `NEXT_PUBLIC_SOLANA_NETWORK` | no | `devnet` | `localnet`, `devnet` or `mainnet-beta` |
| `NEXT_PUBLIC_SOLANA_RPC_URL` | no | `https://api.devnet.solana.com` | RPC for reads and sends |
| `NEXT_PUBLIC_PAYDAY_PROGRAM_ID` | **yes** | — | Payday program address |
| `NEXT_PUBLIC_API_URL` | no | `http://localhost:4000` | API base URL |

Everything here ships to the browser. Never put a secret in a `NEXT_PUBLIC_*` variable.

## API (`apps/api`, server only)

| Variable | Required | Default | Purpose |
|---|---|---|---|
| `NODE_ENV` | no | `development` | |
| `PORT` | no | `4000` | |
| `DATABASE_URL` | **yes** | — | `postgresql://` connection string |
| `SOLANA_NETWORK` | **yes** | — | Cluster name |
| `SOLANA_RPC_URL` | **yes** | — | RPC for indexing and transaction preparation |
| `PAYDAY_PROGRAM_ID` | **yes** | — | Program address |
| `USDC_MINT_ADDRESS` | **yes** | — | Settlement mint. Must equal `PlatformConfig.usdc_mint` on-chain. Devnet: `4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU` (ADR-0009) |
| `AUTH_SECRET` | **yes** | — | At least 32 characters. Signs sessions |
| `WEB_ORIGIN` | no | `http://localhost:3000` | Only origin allowed by CORS |
| `INDEXER_ENABLED` | no | `false` | `true`/`false`/`1`/`0`. Starts the polling indexer that reads program events from `SOLANA_RPC_URL` into the projection tables |
| `INDEXER_POLL_INTERVAL_MS` | no | `5000` | Delay between polls, 1000 to 600000. Failed polls back off exponentially up to 60 s |

## Sponsor (`apps/sponsor`, server only)

| Variable | Required | Default | Purpose |
|---|---|---|---|
| `PORT` | no | `4100` | |
| `SPONSOR_ENABLED` | no | `false` | Kill switch. While false, every sponsorship request is refused |
| `SOLANA_RPC_URL` | **yes** | — | |
| `PAYDAY_PROGRAM_ID` | **yes** | — | The only program whose instructions may be sponsored |
| `SPONSOR_KEYPAIR` | when enabled | — | Path to the fee-payer keypair file. Never the key itself in an env var |
| `SPONSOR_DAILY_LIMIT` | no | `500` | Most transactions sponsored per UTC day |
| `SPONSOR_MAX_TRANSACTION_SIZE` | no | `1232` | Bytes. Solana's packet limit is the ceiling |
| `SPONSOR_MIN_SOL_RESERVE_LAMPORTS` | no | `500000000` | Refuse to sponsor below this fee-payer balance |
