import { describe, expect, it } from "vitest";
import { z } from "zod";
import { booleanFlagSchema, EnvError, loadEnv, solanaClusterSchema } from "./env.js";

const schema = z.object({
  SOLANA_NETWORK: solanaClusterSchema,
  SPONSOR_ENABLED: booleanFlagSchema.default(false),
  AUTH_SECRET: z.string().min(32),
});

describe("loadEnv", () => {
  it("parses a valid environment", () => {
    const env = loadEnv(schema, {
      SOLANA_NETWORK: "devnet",
      SPONSOR_ENABLED: "1",
      AUTH_SECRET: "x".repeat(32),
    });
    expect(env).toEqual({
      SOLANA_NETWORK: "devnet",
      SPONSOR_ENABLED: true,
      AUTH_SECRET: "x".repeat(32),
    });
  });

  it("reports every invalid variable and never echoes values", () => {
    const secret = "short-secret";
    try {
      loadEnv(schema, { SOLANA_NETWORK: "testnet", AUTH_SECRET: secret });
      expect.unreachable();
    } catch (error) {
      expect(error).toBeInstanceOf(EnvError);
      const { issues, message } = error as EnvError;
      expect(issues.map((i) => i.split(":")[0])).toEqual(["SOLANA_NETWORK", "AUTH_SECRET"]);
      expect(message).not.toContain(secret);
    }
  });

  it("refuses ambiguous boolean flags", () => {
    expect(() =>
      loadEnv(schema, {
        SOLANA_NETWORK: "devnet",
        SPONSOR_ENABLED: "yes",
        AUTH_SECRET: "x".repeat(32),
      }),
    ).toThrow(EnvError);
  });
});
