import { describe, expect, it } from "vitest";
import { formatUsdc, parseUsdc, splitUsdc, U64_MAX, usdcDecimal } from "./money.js";

describe("parseUsdc", () => {
  it.each([
    ["0", 0n],
    ["1", 1_000_000n],
    ["1234.5", 1_234_500_000n],
    ["0.000001", 1n],
    ["  12.50 ", 12_500_000n],
    ["3000", 3_000_000_000n],
  ])("%s -> %s", (input, expected) => {
    expect(parseUsdc(input)).toBe(expected);
  });

  it.each(["", "abc", "1,000", "12,50", "-1", "1.", ".5", "1.0000001", "1e6", "0x10", "Infinity"])(
    "refuses %j",
    (input) => {
      expect(() => parseUsdc(input)).toThrow(RangeError);
    },
  );

  it("accepts the largest u64 amount and refuses one unit more", () => {
    const max = `${U64_MAX / 1_000_000n}.${(U64_MAX % 1_000_000n).toString().padStart(6, "0")}`;
    expect(parseUsdc(max)).toBe(U64_MAX);
    const over = `${(U64_MAX + 1n) / 1_000_000n}.${((U64_MAX + 1n) % 1_000_000n).toString().padStart(6, "0")}`;
    expect(() => parseUsdc(over)).toThrow(/larger than/);
  });
});

describe("formatUsdc", () => {
  it.each([
    [0n, 2, "0.00"],
    [1_234_500_000n, 2, "1,234.50"],
    [1n, 2, "0.00"],
    [1n, 6, "0.000001"],
    [1_999_999n, 2, "1.99"],
    [1_500_000n, 6, "1.50"],
    [-2_500_000n, 2, "-2.50"],
    [10_000_000n, 0, "10"],
  ])("%s at %s decimals -> %s", (units, decimals, expected) => {
    expect(formatUsdc(units, decimals)).toBe(expected);
  });

  it("round-trips through parseUsdc", () => {
    for (const units of [0n, 1n, 999_999n, 1_000_000n, 123_456_789_012n]) {
      expect(parseUsdc(usdcDecimal(units))).toBe(units);
    }
  });
});

describe("splitUsdc and usdcDecimal", () => {
  it("splits cents from the sub-cent tail", () => {
    expect(splitUsdc(1_234_567_890n)).toEqual(["1,234.56", "7890"]);
    expect(splitUsdc(5n)).toEqual(["0.00", "0005"]);
  });

  it("writes plain decimals", () => {
    expect(usdcDecimal(1_234_500_000n)).toBe("1234.500000");
    expect(usdcDecimal(1n)).toBe("0.000001");
    expect(usdcDecimal(-1n)).toBe("-0.000001");
  });
});
