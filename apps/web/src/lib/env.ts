import { loadEnv, solanaClusterSchema } from "@payday/config";
import { DEVNET_USDC_MINT, PAYDAY_PROGRAM_ADDRESS } from "@payday/sdk";
import { solanaAddressSchema } from "@payday/validation";
import { z } from "zod";

const publicEnvSchema = z.object({
  NEXT_PUBLIC_SOLANA_NETWORK: solanaClusterSchema.default("devnet"),
  NEXT_PUBLIC_SOLANA_RPC_URL: z.url().default("https://api.devnet.solana.com"),
  NEXT_PUBLIC_PAYDAY_PROGRAM_ID: solanaAddressSchema.default(PAYDAY_PROGRAM_ADDRESS),
  NEXT_PUBLIC_USDC_MINT: solanaAddressSchema.default(DEVNET_USDC_MINT),
  NEXT_PUBLIC_API_URL: z.url().default("http://localhost:4000"),
});

export type PublicEnv = z.infer<typeof publicEnvSchema>;

/**
 * Browser-safe configuration, validated when the module loads so a bad build fails early.
 * Each variable is read by its full name because Next.js inlines NEXT_PUBLIC_* values only
 * for static references. Server secrets never belong here.
 */
export const publicEnv: PublicEnv = loadEnv(publicEnvSchema, {
  NEXT_PUBLIC_SOLANA_NETWORK: process.env.NEXT_PUBLIC_SOLANA_NETWORK,
  NEXT_PUBLIC_SOLANA_RPC_URL: process.env.NEXT_PUBLIC_SOLANA_RPC_URL,
  NEXT_PUBLIC_PAYDAY_PROGRAM_ID: process.env.NEXT_PUBLIC_PAYDAY_PROGRAM_ID,
  NEXT_PUBLIC_USDC_MINT: process.env.NEXT_PUBLIC_USDC_MINT,
  NEXT_PUBLIC_API_URL: process.env.NEXT_PUBLIC_API_URL,
});
