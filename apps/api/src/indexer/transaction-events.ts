import { getBase58Encoder } from "@solana/kit";
import { type DecodedEvent, decodeEventInstruction } from "./event-decoder.js";

/** The parts of a `getTransaction` (encoding "json") result that the indexer reads. */
export interface JsonTransaction {
  slot: bigint | number;
  blockTime: bigint | number | null;
  meta: {
    err: unknown;
    innerInstructions?:
      | readonly {
          index: number;
          instructions: readonly { programIdIndex: number; data: string }[];
        }[]
      | null;
    loadedAddresses?: { writable: readonly string[]; readonly: readonly string[] } | null;
  } | null;
  transaction: { message: { accountKeys: readonly string[] } };
}

export interface LocatedEvent extends DecodedEvent {
  /** Index of the top-level instruction whose inner instructions carry the event. */
  instructionIndex: number;
  /** Position of the event among that instruction's Payday events. */
  eventIndex: number;
}

const base58 = getBase58Encoder();

/**
 * Every Payday event in a successful transaction, in execution order. A failed transaction (or
 * one without metadata) yields nothing: its state changes were rolled back (threat B-01).
 */
export function extractPaydayEvents(tx: JsonTransaction, programId: string): LocatedEvent[] {
  if (!tx.meta || tx.meta.err !== null) return [];
  const loaded = tx.meta.loadedAddresses;
  const keys = [
    ...tx.transaction.message.accountKeys,
    ...(loaded?.writable ?? []),
    ...(loaded?.readonly ?? []),
  ];
  const events: LocatedEvent[] = [];
  for (const group of tx.meta.innerInstructions ?? []) {
    let eventIndex = 0;
    for (const ix of group.instructions) {
      if (keys[ix.programIdIndex] !== programId) continue;
      const decoded = decodeEventInstruction(Uint8Array.from(base58.encode(ix.data)));
      if (!decoded) continue;
      events.push({ ...decoded, instructionIndex: group.index, eventIndex });
      eventIndex += 1;
    }
  }
  return events.sort((a, b) => a.instructionIndex - b.instructionIndex);
}
