import { getAddressDecoder } from "@solana/kit";
import { type IdlEventLayout, type IdlFieldType, PAYDAY_EVENT_LAYOUTS } from "./idl-events.js";

/** Anchor's `EVENT_IX_TAG_LE`: the first 8 bytes of every `emit_cpi!` self-invocation. */
export const EVENT_IX_TAG = Uint8Array.from([0xe4, 0x45, 0xa5, 0x2e, 0x51, 0xcb, 0x9a, 0x1d]);

export type EventFieldValue = string | bigint | boolean | null;

export interface DecodedEvent {
  name: string;
  fields: Record<string, EventFieldValue>;
}

export class EventDecodeError extends Error {}

const addressDecoder = getAddressDecoder();

const layoutsByDiscriminator = new Map<string, IdlEventLayout>(
  PAYDAY_EVENT_LAYOUTS.map((layout) => [discriminatorKey(layout.discriminator), layout]),
);

function discriminatorKey(bytes: ArrayLike<number>): string {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function startsWith(data: Uint8Array, prefix: Uint8Array): boolean {
  return data.length >= prefix.length && prefix.every((byte, i) => data[i] === byte);
}

class BorshReader {
  private offset = 0;
  private readonly view: DataView;

  constructor(private readonly bytes: Uint8Array) {
    this.view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  }

  get remaining(): number {
    return this.bytes.length - this.offset;
  }

  private take(length: number): number {
    if (this.remaining < length) throw new EventDecodeError("Event data is truncated");
    const start = this.offset;
    this.offset += length;
    return start;
  }

  read(type: IdlFieldType): EventFieldValue {
    if (typeof type === "object") {
      const tag = this.view.getUint8(this.take(1));
      if (tag === 0) return null;
      if (tag !== 1) throw new EventDecodeError(`Invalid option tag ${tag}`);
      return this.read(type.option);
    }
    switch (type) {
      case "pubkey": {
        const start = this.take(32);
        return addressDecoder.decode(this.bytes.subarray(start, start + 32));
      }
      case "u64":
        return this.view.getBigUint64(this.take(8), true);
      case "i64":
        return this.view.getBigInt64(this.take(8), true);
      case "bool": {
        const value = this.view.getUint8(this.take(1));
        if (value > 1) throw new EventDecodeError(`Invalid bool byte ${value}`);
        return value === 1;
      }
    }
  }
}

/**
 * Decodes the data of one Payday self-CPI event instruction. Returns null when the data is not an
 * event (no event tag) or names an event this build does not know. Throws on a known event whose
 * bytes do not match its layout, because that means the IDL and the program disagree.
 */
export function decodeEventInstruction(data: Uint8Array): DecodedEvent | null {
  if (!startsWith(data, EVENT_IX_TAG) || data.length < 16) return null;
  const layout = layoutsByDiscriminator.get(discriminatorKey(data.subarray(8, 16)));
  if (!layout) return null;
  const reader = new BorshReader(data.subarray(16));
  const fields: Record<string, EventFieldValue> = {};
  for (const field of layout.fields) fields[field.name] = reader.read(field.type);
  if (reader.remaining !== 0) {
    throw new EventDecodeError(`${layout.name} has ${reader.remaining} trailing bytes`);
  }
  return { name: layout.name, fields };
}

/** JSON-safe copy of decoded fields: bigints become decimal strings. */
export function fieldsToJson(fields: Record<string, EventFieldValue>): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(fields).map(([key, value]) => [
      key,
      typeof value === "bigint" ? value.toString() : value,
    ]),
  );
}
