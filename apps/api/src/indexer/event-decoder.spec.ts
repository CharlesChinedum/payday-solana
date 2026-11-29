import { readFileSync } from "node:fs";
import { getAddressEncoder } from "@solana/kit";
import { decodeEventInstruction, EventDecodeError } from "./event-decoder.js";
import { PAYDAY_EVENT_LAYOUTS } from "./idl-events.js";

const ORG = "5pgGKjLiJMAmp4LEKfSoHagmEsrxWtC3FqWxmN4pCrAi";
const STREAM = "4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU";
const TRANCHE = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
const EMPLOYEE = "11111111111111111111111111111112";
const DEST = "SysvarC1ock11111111111111111111111111111111";

const pk = (address: string) => Array.from(getAddressEncoder().encode(address as never));
const u64 = (value: bigint) => {
  const bytes = new Uint8Array(8);
  new DataView(bytes.buffer).setBigUint64(0, value, true);
  return Array.from(bytes);
};
const i64 = (value: bigint) => {
  const bytes = new Uint8Array(8);
  new DataView(bytes.buffer).setBigInt64(0, value, true);
  return Array.from(bytes);
};
const TAG = [0xe4, 0x45, 0xa5, 0x2e, 0x51, 0xcb, 0x9a, 0x1d];

describe("decodeEventInstruction", () => {
  it("decodes a hand-built TrancheFunded", () => {
    const data = Uint8Array.from([
      ...TAG,
      ...[133, 33, 60, 172, 122, 11, 106, 113],
      ...pk(ORG),
      ...pk(STREAM),
      ...pk(TRANCHE),
      ...pk(EMPLOYEE),
      ...u64(2n),
      ...u64(18_446_744_073_709_551_615n),
      ...i64(1_764_000_000n),
      ...i64(1_766_592_000n),
      ...u64(5_000_000_000n),
      ...i64(-1n),
    ]);
    expect(decodeEventInstruction(data)).toEqual({
      name: "TrancheFunded",
      fields: {
        organization: ORG,
        stream: STREAM,
        tranche: TRANCHE,
        employee: EMPLOYEE,
        tranche_index: 2n,
        amount: 18_446_744_073_709_551_615n,
        start_time: 1_764_000_000n,
        end_time: 1_766_592_000n,
        organization_total_funded: 5_000_000_000n,
        timestamp: -1n,
      },
    });
  });

  it("decodes a hand-built WithdrawalCompleted", () => {
    const data = Uint8Array.from([
      ...TAG,
      ...[190, 43, 125, 91, 115, 50, 166, 172],
      ...pk(ORG),
      ...pk(STREAM),
      ...pk(TRANCHE),
      ...pk(EMPLOYEE),
      ...pk(DEST),
      ...u64(1_250_500_000n),
      ...u64(2_000_000_000n),
      ...u64(3_000_000_000n),
      ...i64(1_764_086_400n),
    ]);
    expect(decodeEventInstruction(data)).toEqual({
      name: "WithdrawalCompleted",
      fields: {
        organization: ORG,
        stream: STREAM,
        tranche: TRANCHE,
        employee: EMPLOYEE,
        destination: DEST,
        amount: 1_250_500_000n,
        tranche_withdrawn: 2_000_000_000n,
        organization_total_withdrawn: 3_000_000_000n,
        timestamp: 1_764_086_400n,
      },
    });
  });

  it("decodes bools in OrganizationStatusChanged", () => {
    const data = Uint8Array.from([
      ...TAG,
      ...[196, 113, 51, 140, 123, 217, 46, 77],
      ...pk(ORG),
      ...pk(EMPLOYEE),
      0,
      ...i64(7n),
    ]);
    expect(decodeEventInstruction(data)?.fields).toMatchObject({ active: false, timestamp: 7n });
  });

  it("ignores data without the event tag or with an unknown discriminator", () => {
    expect(decodeEventInstruction(Uint8Array.from([1, 2, 3]))).toBeNull();
    expect(decodeEventInstruction(Uint8Array.from([...TAG, 0, 0, 0, 0, 0, 0, 0, 0]))).toBeNull();
    const notTagged = Uint8Array.from([0, ...TAG.slice(1), 133, 33, 60, 172, 122, 11, 106, 113]);
    expect(decodeEventInstruction(notTagged)).toBeNull();
  });

  it("rejects truncated data, trailing bytes and invalid bools", () => {
    const disc = [196, 113, 51, 140, 123, 217, 46, 77];
    const valid = [...TAG, ...disc, ...pk(ORG), ...pk(EMPLOYEE), 1, ...i64(7n)];
    expect(() => decodeEventInstruction(Uint8Array.from(valid.slice(0, -1)))).toThrow(
      EventDecodeError,
    );
    expect(() => decodeEventInstruction(Uint8Array.from([...valid, 0]))).toThrow(EventDecodeError);
    const badBool = [...valid];
    badBool[16 + 64] = 2;
    expect(() => decodeEventInstruction(Uint8Array.from(badBool))).toThrow(EventDecodeError);
  });
});

describe("PAYDAY_EVENT_LAYOUTS", () => {
  it("matches the program IDL in packages/sdk", () => {
    const idl = JSON.parse(
      readFileSync(
        new URL("../../../../packages/sdk/src/idl/payday.json", import.meta.url),
        "utf8",
      ),
    ) as {
      events: { name: string; discriminator: number[] }[];
      types: { name: string; type: { fields: { name: string; type: unknown }[] } }[];
    };
    const fromIdl = idl.events
      .map((event) => ({
        name: event.name,
        discriminator: event.discriminator,
        fields: (idl.types.find((type) => type.name === event.name)?.type.fields ?? []).map(
          (field) => ({ name: field.name, type: field.type }),
        ),
      }))
      .sort((a, b) => a.name.localeCompare(b.name));
    expect(PAYDAY_EVENT_LAYOUTS).toEqual(fromIdl);
  });
});
