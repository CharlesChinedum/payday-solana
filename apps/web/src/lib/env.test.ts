import type { EnvError } from "@payday/config";
import { beforeEach, describe, expect, it, vi } from "vitest";

const PROGRAM_ID = "5pgGKjLiJMAmp4LEKfSoHagmEsrxWtC3FqWxmN4pCrAi";

describe("publicEnv", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.unstubAllEnvs();
  });

  it("applies devnet defaults when only the program ID is set", async () => {
    vi.stubEnv("NEXT_PUBLIC_PAYDAY_PROGRAM_ID", PROGRAM_ID);
    const { publicEnv } = await import("./env");
    expect(publicEnv).toMatchObject({
      NEXT_PUBLIC_SOLANA_NETWORK: "devnet",
      NEXT_PUBLIC_SOLANA_RPC_URL: "https://api.devnet.solana.com",
      NEXT_PUBLIC_PAYDAY_PROGRAM_ID: PROGRAM_ID,
    });
  });

  it("fails fast on a missing program ID or unknown network", async () => {
    vi.stubEnv("NEXT_PUBLIC_PAYDAY_PROGRAM_ID", "");
    vi.stubEnv("NEXT_PUBLIC_SOLANA_NETWORK", "testnet");
    const error: unknown = await import("./env").then(
      () => null,
      (reason: unknown) => reason,
    );
    // resetModules loads a fresh @payday/config, so compare by name rather than instanceof.
    expect(error).toMatchObject({ name: "EnvError" });
    expect((error as EnvError).issues.map((issue) => issue.split(":")[0]).sort()).toEqual([
      "NEXT_PUBLIC_PAYDAY_PROGRAM_ID",
      "NEXT_PUBLIC_SOLANA_NETWORK",
    ]);
  });
});
