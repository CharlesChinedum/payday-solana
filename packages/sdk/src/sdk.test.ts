import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { address, getAddressEncoder, getI64Encoder, getU64Encoder } from "@solana/kit";
import { describe, expect, it } from "vitest";
import { decodeStream, decodeTranche } from "./accounts.js";
import { ACCOUNT_DISCRIMINATORS } from "./constants.js";
import { findPaydayErrorCode, getPaydayError } from "./errors.js";
import { findOrganizationPda, findPlatformConfigPda } from "./pdas.js";
import { effectiveEnd, validateTrancheSchedule, vestedWithCancellation } from "./vesting.js";

type Vector = {
  name: string;
  amount: string;
  start: string;
  end: string;
  now: string;
  trancheCancelledAt?: string;
  streamCancelledAt?: string;
  vested?: string;
  error?: string;
};

const vectors = JSON.parse(
  readFileSync(
    fileURLToPath(new URL("../../../programs/payday/tests/vectors/vesting.json", import.meta.url)),
    "utf8",
  ),
) as Vector[];

const opt = (v: string | undefined) => (v === undefined ? null : BigInt(v));

describe("vesting mirror matches the program's vectors", () => {
  it.each(vectors)("$name", (v) => {
    const run = () =>
      vestedWithCancellation(
        BigInt(v.amount),
        BigInt(v.start),
        BigInt(v.end),
        opt(v.trancheCancelledAt),
        opt(v.streamCancelledAt),
        BigInt(v.now),
      );
    if (v.error) {
      expect(run).toThrow(v.error);
    } else {
      expect(run()).toBe(BigInt(v.vested ?? "x"));
    }
  });

  it("effective end takes the earliest existing time", () => {
    expect(effectiveEnd(100n)).toBe(100n);
    expect(effectiveEnd(100n, 40n, 30n)).toBe(30n);
    expect(effectiveEnd(100n, 150n, 120n)).toBe(100n);
  });
});

describe("schedule validation", () => {
  const now = 1_767_225_600n;
  const base = { amount: 1n, now, lastTrancheEndTime: 0n, streamCancelled: false };
  it("accepts a 10 minute tranche starting now", () => {
    expect(validateTrancheSchedule({ ...base, start: now, end: now + 600n })).toBeNull();
  });
  it("rejects too short, overlapping and far-future schedules", () => {
    expect(validateTrancheSchedule({ ...base, start: now, end: now + 59n })).toMatch(/60/);
    expect(
      validateTrancheSchedule({
        ...base,
        lastTrancheEndTime: now + 1n,
        start: now,
        end: now + 600n,
      }),
    ).toMatch(/funded until/);
    expect(
      validateTrancheSchedule({ ...base, start: now + 400n * 86_400n, end: now + 401n * 86_400n }),
    ).toMatch(/366/);
  });
});

describe("accounts", () => {
  const key = (seed: number) =>
    getAddressEncoder()
      .encode(address("11111111111111111111111111111111"))
      .map(() => seed);
  const u64 = getU64Encoder();
  const i64 = getI64Encoder();

  it("decodes a stream with and without cancelled_at", () => {
    const head = [
      ...ACCOUNT_DISCRIMINATORS.Stream,
      ...key(1),
      ...key(2),
      ...u64.encode(3n),
      ...u64.encode(4n),
      ...i64.encode(5n),
      ...i64.encode(6n),
    ];
    const none = decodeStream(Uint8Array.from([...head, 0, 254, 0, 0, 0, 0, 0, 0, 0, 0]));
    expect(none).toMatchObject({
      streamId: 3n,
      nextTrancheIndex: 4n,
      cancelledAt: null,
      bump: 254,
    });
    const some = decodeStream(Uint8Array.from([...head, 1, ...i64.encode(7n), 253]));
    expect(some).toMatchObject({ cancelledAt: 7n, bump: 253 });
  });

  it("refuses the wrong discriminator", () => {
    expect(() => decodeTranche(new Uint8Array(200))).toThrow(/discriminator/);
  });
});

describe("pdas and errors", () => {
  it("derives deterministic addresses", async () => {
    const creator = address("4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU");
    expect(await findOrganizationPda(creator, 1n)).toBe(await findOrganizationPda(creator, 1n));
    expect(await findOrganizationPda(creator, 1n)).not.toBe(await findOrganizationPda(creator, 2n));
    expect(typeof (await findPlatformConfigPda())).toBe("string");
  });

  it("maps program error codes to messages", () => {
    expect(getPaydayError(6012)?.name).toBe("InsufficientVestedBalance");
    expect(findPaydayErrorCode({ context: { code: 6024 } })).toBe(6024);
    expect(
      findPaydayErrorCode(new Error("x", { cause: { message: "custom program error: 0x1770" } })),
    ).toBe(6000);
  });
});
