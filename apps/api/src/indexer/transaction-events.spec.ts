import {
  OTHER,
  PROGRAM_ID,
  paydayTransaction,
  streamCreated,
  trancheFunded,
  withdrawalCompleted,
} from "../../test/fixtures.js";
import { extractPaydayEvents } from "./transaction-events.js";

describe("extractPaydayEvents", () => {
  it("finds Payday events in inner instructions with their positions", () => {
    const tx = paydayTransaction([streamCreated(), trancheFunded()]);
    const events = extractPaydayEvents(tx, PROGRAM_ID);
    expect(
      events.map(({ name, instructionIndex, eventIndex }) => ({
        name,
        instructionIndex,
        eventIndex,
      })),
    ).toEqual([
      { name: "StreamCreated", instructionIndex: 0, eventIndex: 0 },
      { name: "TrancheFunded", instructionIndex: 0, eventIndex: 1 },
    ]);
  });

  it("skips failed transactions", () => {
    const base = paydayTransaction([trancheFunded()]);
    const failed = {
      ...base,
      meta: base.meta && { ...base.meta, err: { InstructionError: [0, "Custom"] } },
    };
    expect(extractPaydayEvents(failed, PROGRAM_ID)).toEqual([]);
    expect(extractPaydayEvents({ ...base, meta: null }, PROGRAM_ID)).toEqual([]);
  });

  it("ignores event-shaped data from another program", () => {
    const tx = paydayTransaction([withdrawalCompleted(1n, 1n)]);
    expect(extractPaydayEvents(tx, OTHER)).toEqual([]);
  });

  it("resolves the program through address lookup table keys", () => {
    const base = paydayTransaction([trancheFunded()]);
    const tx = {
      ...base,
      transaction: { message: { accountKeys: [OTHER] } },
      meta: base.meta && {
        ...base.meta,
        loadedAddresses: { writable: [PROGRAM_ID], readonly: [OTHER] },
      },
    };
    expect(extractPaydayEvents(tx, PROGRAM_ID).map((event) => event.name)).toEqual([
      "TrancheFunded",
    ]);
  });
});
