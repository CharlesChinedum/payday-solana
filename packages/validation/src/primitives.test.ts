import { describe, expect, it } from "vitest";
import {
  positiveUsdcAmountSchema,
  solanaAddressSchema,
  unixSecondsSchema,
  usdcAmountSchema,
} from "./primitives.js";

describe("solanaAddressSchema", () => {
  it("accepts base58 32-byte addresses", () => {
    for (const address of [
      "11111111111111111111111111111111",
      "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA",
      "5pgGKjLiJMAmp4LEKfSoHagmEsrxWtC3FqWxmN4pCrAi",
    ]) {
      expect(solanaAddressSchema.parse(` ${address} `)).toBe(address);
    }
  });

  it.each([
    "",
    "not-an-address",
    "0OIl0OIl0OIl0OIl0OIl0OIl0OIl0OIl",
    "1111111111111111111111111111111",
    "0x5pgGKjLiJMAmp4LEKfSoHagmEsrxWtC3FqWxmN4pCrAi",
  ])("refuses %j", (value) => {
    expect(solanaAddressSchema.safeParse(value).success).toBe(false);
  });
});

describe("USDC amount schemas", () => {
  it("parses to base units", () => {
    expect(usdcAmountSchema.parse("1250.5")).toBe(1_250_500_000n);
    expect(usdcAmountSchema.parse("0")).toBe(0n);
  });

  it("reports parse failures as issues, not exceptions", () => {
    const result = usdcAmountSchema.safeParse("1,000");
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toMatch(/without commas/);
  });

  it("requires positive amounts where asked", () => {
    expect(positiveUsdcAmountSchema.safeParse("0").success).toBe(false);
    expect(positiveUsdcAmountSchema.parse("0.000001")).toBe(1n);
  });
});

describe("unixSecondsSchema", () => {
  it("accepts whole non-negative seconds only", () => {
    expect(unixSecondsSchema.parse(1_764_000_000)).toBe(1_764_000_000);
    for (const bad of [-1, 1.5, Number.NaN, 9e15]) {
      expect(unixSecondsSchema.safeParse(bad).success).toBe(false);
    }
  });
});
