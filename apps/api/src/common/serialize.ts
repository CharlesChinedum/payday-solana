import { Prisma } from "../generated/prisma/client.js";

export type Json = string | number | boolean | null | Json[] | { [key: string]: Json };

/**
 * Converts a Prisma row to JSON: bigint and Decimal become decimal strings (base units never
 * pass through a float), dates become ISO strings.
 */
export function toJson(value: unknown): Json {
  if (value === null || value === undefined) return null;
  if (typeof value === "bigint") return value.toString();
  if (Prisma.Decimal.isDecimal(value)) return (value as Prisma.Decimal).toFixed(0);
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) return value.map(toJson);
  if (typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([key, inner]) => [key, toJson(inner)]));
  }
  return value as Json;
}
