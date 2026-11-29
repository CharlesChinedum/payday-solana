import type { Stream, Tranche } from "./accounts.js";
import {
  MAX_TRANCHE_BACKDATE_SECONDS,
  MAX_TRANCHE_DURATION_SECONDS,
  MAX_TRANCHE_START_DELAY_SECONDS,
  MIN_TRANCHE_DURATION_SECONDS,
} from "./constants.js";

/**
 * Bigint mirror of programs/payday/src/utils/vesting.rs. Checked against the same vectors.
 * Numbers here are estimates for display; the program decides what can be withdrawn.
 */
export class VestingError extends Error {
  constructor(readonly code: "InvalidDuration" | "AccountingInvariantViolation") {
    super(code);
    this.name = "VestingError";
  }
}

export function vestedAmount(amount: bigint, start: bigint, end: bigint, now: bigint): bigint {
  if (start >= end) throw new VestingError("InvalidDuration");
  if (now <= start) return 0n;
  if (now >= end) return amount;
  return (amount * (now - start)) / (end - start);
}

export function effectiveEnd(
  end: bigint,
  trancheCancelledAt: bigint | null = null,
  streamCancelledAt: bigint | null = null,
): bigint {
  let result = end;
  for (const t of [trancheCancelledAt, streamCancelledAt]) {
    if (t !== null && t < result) result = t;
  }
  return result;
}

export function vestedWithCancellation(
  amount: bigint,
  start: bigint,
  end: bigint,
  trancheCancelledAt: bigint | null,
  streamCancelledAt: bigint | null,
  now: bigint,
): bigint {
  const until = effectiveEnd(end, trancheCancelledAt, streamCancelledAt);
  return vestedAmount(amount, start, end, now < until ? now : until);
}

export type TrancheBalances = {
  vested: bigint;
  claimable: bigint;
  unearned: bigint;
  outstanding: bigint;
};

function checkedSub(a: bigint, b: bigint): bigint {
  if (b > a) throw new VestingError("AccountingInvariantViolation");
  return a - b;
}

/** O = A − W − R, C = V_eff − W, U = A − V_eff − R (docs/program/accounting-model.md §1). */
export function trancheBalances(
  tranche: Pick<
    Tranche,
    "amount" | "withdrawn" | "refunded" | "startTime" | "endTime" | "cancelledAt"
  >,
  stream: Pick<Stream, "cancelledAt"> | null,
  now: bigint,
): TrancheBalances {
  const vested = vestedWithCancellation(
    tranche.amount,
    tranche.startTime,
    tranche.endTime,
    tranche.cancelledAt,
    stream?.cancelledAt ?? null,
    now,
  );
  return {
    vested,
    claimable: checkedSub(vested, tranche.withdrawn),
    unearned: checkedSub(checkedSub(tranche.amount, vested), tranche.refunded),
    outstanding: checkedSub(checkedSub(tranche.amount, tranche.withdrawn), tranche.refunded),
  };
}

/**
 * Client-side copy of validate_tranche_schedule (ADR-0012). Returns a human message, or null
 * when the program should accept the schedule.
 */
export function validateTrancheSchedule(input: {
  amount: bigint;
  start: bigint;
  end: bigint;
  now: bigint;
  lastTrancheEndTime: bigint;
  streamCancelled: boolean;
}): string | null {
  const { amount, start, end, now } = input;
  if (input.streamCancelled) return "This stream is cancelled and cannot be funded.";
  if (amount <= 0n) return "Enter an amount greater than zero.";
  if (start <= 0n || start >= end) return "The end must be after the start.";
  const duration = end - start;
  if (duration < MIN_TRANCHE_DURATION_SECONDS) return "A tranche must last at least 60 seconds.";
  if (duration > MAX_TRANCHE_DURATION_SECONDS) return "A tranche can last at most 4 years.";
  if (start < now - MAX_TRANCHE_BACKDATE_SECONDS) return "The start can be at most 366 days ago.";
  if (start > now + MAX_TRANCHE_START_DELAY_SECONDS)
    return "The start must be within 366 days from now.";
  if (start < input.lastTrancheEndTime) {
    return `This stream is funded until ${new Date(Number(input.lastTrancheEndTime) * 1000).toLocaleString()}. Start at or after that.`;
  }
  return null;
}
