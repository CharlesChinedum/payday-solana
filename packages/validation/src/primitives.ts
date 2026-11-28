import { parseUsdc } from "@payday/sdk";
import { type Address, isAddress } from "@solana/kit";
import { z } from "zod";

/** A base58 Solana address (32 bytes). Checks the encoding only, not whether the account exists. */
export const solanaAddressSchema: z.ZodType<Address, string> = z
  .string()
  .trim()
  .refine((value): value is Address => isAddress(value), { message: "Not a valid Solana address" })
  .transform((value) => value as Address);

/** A decimal USDC string such as "1250.50", parsed to bigint base units. Zero is allowed. */
export const usdcAmountSchema = z.string().transform((value, ctx) => {
  try {
    return parseUsdc(value);
  } catch (error) {
    ctx.addIssue({ code: "custom", message: (error as Error).message });
    return z.NEVER;
  }
});

/** A USDC amount that must be more than zero, as funding and withdrawals require. */
export const positiveUsdcAmountSchema = usdcAmountSchema.refine((units) => units > 0n, {
  message: "Amount must be more than zero",
});

/** Whole Unix seconds within the range Solana's i64 clock and JavaScript dates share. */
export const unixSecondsSchema = z.number().int().min(0).max(8_640_000_000_000);
