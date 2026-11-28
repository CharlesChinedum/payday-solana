import { booleanFlagSchema, loadEnv } from "@payday/config";
import { solanaAddressSchema } from "@payday/validation";
import { z } from "zod";

/** Solana's maximum serialized transaction size (one packet). */
export const SOLANA_PACKET_LIMIT = 1232;

export const sponsorEnvSchema = z
  .object({
    PORT: z.coerce.number().int().min(1).max(65_535).default(4100),
    SPONSOR_ENABLED: booleanFlagSchema.default(false),
    SOLANA_RPC_URL: z.url(),
    PAYDAY_PROGRAM_ID: solanaAddressSchema,
    /** Path to the fee-payer keypair file; the key itself never goes in an env var. */
    SPONSOR_KEYPAIR: z.string().min(1).optional(),
    SPONSOR_DAILY_LIMIT: z.coerce.number().int().min(0).default(500),
    SPONSOR_MAX_TRANSACTION_SIZE: z.coerce
      .number()
      .int()
      .min(1)
      .max(SOLANA_PACKET_LIMIT)
      .default(SOLANA_PACKET_LIMIT),
    SPONSOR_MIN_SOL_RESERVE_LAMPORTS: z.coerce.bigint().min(0n).default(500_000_000n),
  })
  .refine((env) => !env.SPONSOR_ENABLED || env.SPONSOR_KEYPAIR, {
    path: ["SPONSOR_KEYPAIR"],
    message: "required when SPONSOR_ENABLED is true",
  });

export type SponsorEnv = z.infer<typeof sponsorEnvSchema>;

export function loadSponsorEnv(
  source: Record<string, string | undefined> = process.env,
): SponsorEnv {
  return loadEnv(sponsorEnvSchema, source);
}
