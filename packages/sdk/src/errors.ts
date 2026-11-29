import idl from "./idl/payday.json" with { type: "json" };

export type PaydayProgramError = { code: number; name: string; msg: string };

export const PAYDAY_ERRORS: readonly PaydayProgramError[] = idl.errors;

const byCode = new Map(PAYDAY_ERRORS.map((e) => [e.code, e]));

export function getPaydayError(code: number): PaydayProgramError | undefined {
  return byCode.get(code);
}

const CUSTOM_HEX = /custom program error: 0x([0-9a-f]+)/i;
const CUSTOM_JSON = /"Custom"\s*:\s*(\d+)/;

function walk(error: unknown, seen = new Set<unknown>()): number | undefined {
  if (error === null || typeof error !== "object" || seen.has(error)) return undefined;
  seen.add(error);
  const record = error as Record<string, unknown>;
  const context = record.context as Record<string, unknown> | undefined;
  for (const candidate of [context?.code, record.Custom, context?.Custom]) {
    if (typeof candidate === "number" && byCode.has(candidate)) return candidate;
    if (typeof candidate === "bigint" && byCode.has(Number(candidate))) return Number(candidate);
  }
  if (typeof record.message === "string") {
    const hex = CUSTOM_HEX.exec(record.message);
    if (hex?.[1] && byCode.has(parseInt(hex[1], 16))) return parseInt(hex[1], 16);
    const json = CUSTOM_JSON.exec(record.message);
    if (json?.[1] && byCode.has(Number(json[1]))) return Number(json[1]);
  }
  for (const value of Object.values(record)) {
    const found = walk(value, seen);
    if (found !== undefined) return found;
  }
  return walk(record.cause, seen);
}

/** Finds a Payday program error code (6000+) anywhere in a thrown RPC or wallet error. */
export function findPaydayErrorCode(error: unknown): number | undefined {
  return walk(error);
}
