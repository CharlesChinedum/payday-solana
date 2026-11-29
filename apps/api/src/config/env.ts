import { booleanFlagSchema, loadEnv, solanaClusterSchema } from "@payday/config";
import { solanaAddressSchema } from "@payday/validation";
import { z } from "zod";

export const apiEnvSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().min(1).max(65_535).default(4000),
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  SOLANA_NETWORK: solanaClusterSchema,
  SOLANA_RPC_URL: z.url(),
  PAYDAY_PROGRAM_ID: solanaAddressSchema,
  USDC_MINT_ADDRESS: solanaAddressSchema,
  AUTH_SECRET: z.string().min(32, "must be at least 32 characters"),
  WEB_ORIGIN: z.url().default("http://localhost:3000"),
  INDEXER_ENABLED: booleanFlagSchema.default(false),
  INDEXER_POLL_INTERVAL_MS: z.coerce.number().int().min(1_000).max(600_000).default(5_000),
});

export type ApiEnv = z.infer<typeof apiEnvSchema>;

export const API_ENV = Symbol("API_ENV");

export function loadApiEnv(source: Record<string, string | undefined> = process.env): ApiEnv {
  return loadEnv(apiEnvSchema, source);
}
