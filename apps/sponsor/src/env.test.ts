import { describe, expect, it } from "vitest";
import { loadSponsorEnv } from "./env.js";

const base = {
  SOLANA_RPC_URL: "https://api.devnet.solana.com",
  PAYDAY_PROGRAM_ID: "5pgGKjLiJMAmp4LEKfSoHagmEsrxWtC3FqWxmN4pCrAi",
};

describe("loadSponsorEnv", () => {
  it("is disabled by default, with safe limits", () => {
    expect(loadSponsorEnv(base)).toMatchObject({
      SPONSOR_ENABLED: false,
      SPONSOR_DAILY_LIMIT: 500,
      SPONSOR_MAX_TRANSACTION_SIZE: 1232,
      SPONSOR_MIN_SOL_RESERVE_LAMPORTS: 500_000_000n,
    });
  });

  it("requires a keypair path before it can be enabled", () => {
    expect(() => loadSponsorEnv({ ...base, SPONSOR_ENABLED: "true" })).toThrow(
      /SPONSOR_KEYPAIR: required/,
    );
    expect(
      loadSponsorEnv({
        ...base,
        SPONSOR_ENABLED: "true",
        SPONSOR_KEYPAIR: "/secrets/fee-payer.json",
      }).SPONSOR_ENABLED,
    ).toBe(true);
  });

  it("refuses a transaction size above Solana's packet limit", () => {
    expect(() => loadSponsorEnv({ ...base, SPONSOR_MAX_TRANSACTION_SIZE: "4096" })).toThrow(
      /SPONSOR_MAX_TRANSACTION_SIZE/,
    );
  });
});
