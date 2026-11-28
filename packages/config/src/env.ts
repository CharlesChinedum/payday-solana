import { z } from "zod";

export class EnvError extends Error {
  constructor(public readonly issues: string[]) {
    super(`Invalid environment configuration:\n  ${issues.join("\n  ")}`);
    this.name = "EnvError";
  }
}

/**
 * Validates environment variables at startup and fails with every problem at once.
 * Values are never echoed back, so secrets do not end up in logs.
 */
export function loadEnv<S extends z.ZodType>(
  schema: S,
  source: Record<string, string | undefined> = process.env,
): z.infer<S> {
  const result = schema.safeParse(source);
  if (!result.success) {
    throw new EnvError(
      result.error.issues.map((issue) => `${issue.path.join(".") || "(root)"}: ${issue.message}`),
    );
  }
  return result.data;
}

export const solanaClusterSchema = z.enum(["localnet", "devnet", "mainnet-beta"]);
export type SolanaCluster = z.infer<typeof solanaClusterSchema>;

/** Parses "true"/"false"/"1"/"0" instead of treating any non-empty string as true. */
export const booleanFlagSchema = z
  .enum(["true", "false", "1", "0"])
  .transform((value) => value === "true" || value === "1");
