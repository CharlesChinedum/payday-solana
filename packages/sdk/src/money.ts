/**
 * USDC money helpers. Every amount is a bigint of base units (6 decimals); a JavaScript
 * number is never used for money. Ported from the original Payday web app with its tests.
 */
export const USDC_DECIMALS = 6;
export const USDC_SCALE = 10n ** BigInt(USDC_DECIMALS);
export const U64_MAX = 2n ** 64n - 1n;

const AMOUNT_PATTERN = /^(\d+)(?:\.(\d{1,6}))?$/;

/**
 * "1234.5" -> 1_234_500_000n. Commas are refused rather than stripped: "12,50" may mean twelve
 * and a half, and "1,000" inside a CSV is two columns. Amounts that cannot fit in a u64 are
 * refused because the program could never hold them.
 */
export function parseUsdc(input: string): bigint {
  const match = AMOUNT_PATTERN.exec(input.trim());
  if (!match) {
    throw new RangeError(
      `"${input}" is not a USDC amount: write it like 1000 or 12.50, without commas`,
    );
  }
  const [, whole = "0", fraction = ""] = match;
  const units = BigInt(whole) * USDC_SCALE + BigInt(fraction.padEnd(USDC_DECIMALS, "0"));
  if (units > U64_MAX) throw new RangeError(`"${input}" is larger than any amount Payday can hold`);
  return units;
}

/** 1_234_500_000n -> "1,234.50": at least 2 decimals, up to `decimals`, truncated not rounded. */
export function formatUsdc(units: bigint, decimals = 2): string {
  const sign = units < 0n ? "-" : "";
  const abs = units < 0n ? -units : units;
  const whole = abs / USDC_SCALE;
  const fraction = (abs % USDC_SCALE).toString().padStart(USDC_DECIMALS, "0").slice(0, decimals);
  const shown = fraction.replace(/0+$/, "").padEnd(Math.min(2, decimals), "0");
  return `${sign}${whole.toLocaleString("en-US")}${shown ? `.${shown}` : ""}`;
}

/** Splits for two-tone display: ["1,234.56", "7890"], the sub-cent tail that shows accrual. */
export function splitUsdc(units: bigint): [main: string, tail: string] {
  const fraction = (units % USDC_SCALE).toString().padStart(USDC_DECIMALS, "0");
  return [
    `${(units / USDC_SCALE).toLocaleString("en-US")}.${fraction.slice(0, 2)}`,
    fraction.slice(2),
  ];
}

/** Plain decimal for CSV and payslips: no separators, all 6 decimals. */
export function usdcDecimal(units: bigint): string {
  const sign = units < 0n ? "-" : "";
  const abs = units < 0n ? -units : units;
  return `${sign}${abs / USDC_SCALE}.${(abs % USDC_SCALE).toString().padStart(USDC_DECIMALS, "0")}`;
}
