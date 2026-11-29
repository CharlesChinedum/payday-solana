import { EnvError } from "@payday/config";
import { loadApiEnv } from "./env.js";

const valid = {
  DATABASE_URL: "postgresql://payday:payday@localhost:5432/payday",
  SOLANA_NETWORK: "devnet",
  SOLANA_RPC_URL: "https://api.devnet.solana.com",
  PAYDAY_PROGRAM_ID: "5pgGKjLiJMAmp4LEKfSoHagmEsrxWtC3FqWxmN4pCrAi",
  USDC_MINT_ADDRESS: "4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU",
  AUTH_SECRET: "a".repeat(32),
};

describe("loadApiEnv", () => {
  it("parses a valid environment with defaults", () => {
    expect(loadApiEnv(valid)).toMatchObject({
      PORT: 4000,
      NODE_ENV: "development",
      SOLANA_NETWORK: "devnet",
      INDEXER_ENABLED: false,
      INDEXER_POLL_INTERVAL_MS: 5000,
    });
  });

  it("parses the indexer flag strictly", () => {
    expect(loadApiEnv({ ...valid, INDEXER_ENABLED: "true" }).INDEXER_ENABLED).toBe(true);
    expect(loadApiEnv({ ...valid, INDEXER_ENABLED: "0" }).INDEXER_ENABLED).toBe(false);
    expect(() => loadApiEnv({ ...valid, INDEXER_ENABLED: "yes" })).toThrow(EnvError);
    expect(() => loadApiEnv({ ...valid, INDEXER_POLL_INTERVAL_MS: "10" })).toThrow(EnvError);
  });

  it("rejects a non-Postgres database URL, a short secret and a bad mint", () => {
    try {
      loadApiEnv({
        ...valid,
        DATABASE_URL: "mysql://x@y/z",
        AUTH_SECRET: "short",
        USDC_MINT_ADDRESS: "nope",
      });
      expect.unreachable();
    } catch (error) {
      expect(error).toBeInstanceOf(EnvError);
      expect((error as EnvError).issues.map((issue) => issue.split(":")[0]).sort()).toEqual([
        "AUTH_SECRET",
        "DATABASE_URL",
        "USDC_MINT_ADDRESS",
      ]);
    }
  });
});
