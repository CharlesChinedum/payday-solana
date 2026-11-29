import type { JsonTransaction } from "../src/indexer/transaction-events.js";
import { encodeEvent, toBase58 } from "./event-bytes.js";

export const PROGRAM_ID = "5pgGKjLiJMAmp4LEKfSoHagmEsrxWtC3FqWxmN4pCrAi";
export const ORG = "SysvarRent111111111111111111111111111111111";
export const STREAM = "4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU";
export const TRANCHE = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
export const EMPLOYEE = "SysvarC1ock11111111111111111111111111111111";
export const OTHER = "11111111111111111111111111111112";

/** A successful transaction with one top-level Payday instruction that emitted `events`. */
export function paydayTransaction(
  events: Uint8Array[],
  overrides: Partial<JsonTransaction> = {},
): JsonTransaction {
  return {
    slot: 100n,
    blockTime: 1_764_000_000n,
    meta: {
      err: null,
      innerInstructions: [
        {
          index: 0,
          instructions: [
            // An unrelated CPI (token program) that must be skipped.
            { programIdIndex: 2, data: toBase58(Uint8Array.of(12, 1, 2, 3)) },
            ...events.map((data) => ({ programIdIndex: 1, data: toBase58(data) })),
          ],
        },
      ],
      loadedAddresses: { writable: [], readonly: [] },
    },
    transaction: { message: { accountKeys: [OTHER, PROGRAM_ID, TRANCHE] } },
    ...overrides,
  };
}

export const organizationCreated = () =>
  encodeEvent("OrganizationCreated", {
    organization: ORG,
    creator: OTHER,
    authority: OTHER,
    organization_id: 1n,
    vault: TRANCHE,
    timestamp: 1_764_000_000n,
  });

export const streamCreated = () =>
  encodeEvent("StreamCreated", {
    organization: ORG,
    stream: STREAM,
    employee: EMPLOYEE,
    stream_id: 0n,
    timestamp: 1_764_000_000n,
  });

export const trancheFunded = (amount = 3_000_000_000n) =>
  encodeEvent("TrancheFunded", {
    organization: ORG,
    stream: STREAM,
    tranche: TRANCHE,
    employee: EMPLOYEE,
    tranche_index: 0n,
    amount,
    start_time: 1_764_000_000n,
    end_time: 1_766_592_000n,
    organization_total_funded: amount,
    timestamp: 1_764_000_000n,
  });

export const withdrawalCompleted = (amount: bigint, trancheWithdrawn: bigint) =>
  encodeEvent("WithdrawalCompleted", {
    organization: ORG,
    stream: STREAM,
    tranche: TRANCHE,
    employee: EMPLOYEE,
    destination: OTHER,
    amount,
    tranche_withdrawn: trancheWithdrawn,
    organization_total_withdrawn: trancheWithdrawn,
    timestamp: 1_764_086_400n,
  });
