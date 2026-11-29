import { getAddressEncoder, getBase58Decoder } from "@solana/kit";
import { EVENT_IX_TAG } from "../src/indexer/event-decoder.js";
import { PAYDAY_EVENT_LAYOUTS } from "../src/indexer/idl-events.js";

/** Hand-builds the instruction data of a Payday event, for tests. Kept apart from the decoder. */
export function encodeEvent(
  name: string,
  values: Record<string, string | bigint | boolean>,
): Uint8Array {
  const layout = PAYDAY_EVENT_LAYOUTS.find((candidate) => candidate.name === name);
  if (!layout) throw new Error(`Unknown event ${name}`);
  const parts: Uint8Array[] = [EVENT_IX_TAG, Uint8Array.from(layout.discriminator)];
  for (const field of layout.fields) {
    const value = values[field.name];
    if (value === undefined) throw new Error(`Missing ${field.name}`);
    if (field.type === "pubkey")
      parts.push(Uint8Array.from(getAddressEncoder().encode(value as never)));
    else if (field.type === "bool") parts.push(Uint8Array.of(value ? 1 : 0));
    else {
      const bytes = new Uint8Array(8);
      const view = new DataView(bytes.buffer);
      if (field.type === "u64") view.setBigUint64(0, value as bigint, true);
      else view.setBigInt64(0, value as bigint, true);
      parts.push(bytes);
    }
  }
  const out = new Uint8Array(parts.reduce((total, part) => total + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

export const toBase58 = (bytes: Uint8Array): string => getBase58Decoder().decode(bytes);
