// Event layouts copied from packages/sdk/src/idl/payday.json (the Anchor IDL). The SDK does not
// export the IDL yet, so this copy is kept in step by idl-events.spec.ts, which fails on any drift.

export type IdlFieldType = "pubkey" | "u64" | "i64" | "bool" | { option: IdlFieldType };

export interface IdlEventLayout {
  name: string;
  discriminator: number[];
  fields: { name: string; type: IdlFieldType }[];
}

export const PAYDAY_EVENT_LAYOUTS: readonly IdlEventLayout[] = [
  {
    name: "OrganizationAuthorityTransferred",
    discriminator: [49, 234, 6, 123, 189, 42, 114, 166],
    fields: [
      {
        name: "organization",
        type: "pubkey",
      },
      {
        name: "previous_authority",
        type: "pubkey",
      },
      {
        name: "new_authority",
        type: "pubkey",
      },
      {
        name: "timestamp",
        type: "i64",
      },
    ],
  },
  {
    name: "OrganizationCreated",
    discriminator: [50, 45, 35, 29, 215, 59, 22, 185],
    fields: [
      {
        name: "organization",
        type: "pubkey",
      },
      {
        name: "creator",
        type: "pubkey",
      },
      {
        name: "authority",
        type: "pubkey",
      },
      {
        name: "organization_id",
        type: "u64",
      },
      {
        name: "vault",
        type: "pubkey",
      },
      {
        name: "timestamp",
        type: "i64",
      },
    ],
  },
  {
    name: "OrganizationStatusChanged",
    discriminator: [196, 113, 51, 140, 123, 217, 46, 77],
    fields: [
      {
        name: "organization",
        type: "pubkey",
      },
      {
        name: "authority",
        type: "pubkey",
      },
      {
        name: "active",
        type: "bool",
      },
      {
        name: "timestamp",
        type: "i64",
      },
    ],
  },
  {
    name: "PlatformPauseChanged",
    discriminator: [94, 247, 48, 103, 172, 175, 40, 95],
    fields: [
      {
        name: "authority",
        type: "pubkey",
      },
      {
        name: "paused",
        type: "bool",
      },
      {
        name: "timestamp",
        type: "i64",
      },
    ],
  },
  {
    name: "RefundCompleted",
    discriminator: [9, 190, 224, 211, 171, 92, 167, 108],
    fields: [
      {
        name: "organization",
        type: "pubkey",
      },
      {
        name: "stream",
        type: "pubkey",
      },
      {
        name: "tranche",
        type: "pubkey",
      },
      {
        name: "employee",
        type: "pubkey",
      },
      {
        name: "destination",
        type: "pubkey",
      },
      {
        name: "amount",
        type: "u64",
      },
      {
        name: "tranche_refunded",
        type: "u64",
      },
      {
        name: "organization_total_refunded",
        type: "u64",
      },
      {
        name: "timestamp",
        type: "i64",
      },
    ],
  },
  {
    name: "StreamCancelled",
    discriminator: [91, 215, 29, 237, 194, 6, 184, 92],
    fields: [
      {
        name: "organization",
        type: "pubkey",
      },
      {
        name: "stream",
        type: "pubkey",
      },
      {
        name: "employee",
        type: "pubkey",
      },
      {
        name: "stream_id",
        type: "u64",
      },
      {
        name: "cancelled_at",
        type: "i64",
      },
    ],
  },
  {
    name: "StreamCreated",
    discriminator: [93, 150, 91, 15, 166, 8, 251, 166],
    fields: [
      {
        name: "organization",
        type: "pubkey",
      },
      {
        name: "stream",
        type: "pubkey",
      },
      {
        name: "employee",
        type: "pubkey",
      },
      {
        name: "stream_id",
        type: "u64",
      },
      {
        name: "timestamp",
        type: "i64",
      },
    ],
  },
  {
    name: "TrancheCancelled",
    discriminator: [45, 179, 151, 109, 241, 228, 246, 35],
    fields: [
      {
        name: "organization",
        type: "pubkey",
      },
      {
        name: "stream",
        type: "pubkey",
      },
      {
        name: "tranche",
        type: "pubkey",
      },
      {
        name: "employee",
        type: "pubkey",
      },
      {
        name: "vested_at_cancellation",
        type: "u64",
      },
      {
        name: "cancelled_at",
        type: "i64",
      },
    ],
  },
  {
    name: "TrancheFunded",
    discriminator: [133, 33, 60, 172, 122, 11, 106, 113],
    fields: [
      {
        name: "organization",
        type: "pubkey",
      },
      {
        name: "stream",
        type: "pubkey",
      },
      {
        name: "tranche",
        type: "pubkey",
      },
      {
        name: "employee",
        type: "pubkey",
      },
      {
        name: "tranche_index",
        type: "u64",
      },
      {
        name: "amount",
        type: "u64",
      },
      {
        name: "start_time",
        type: "i64",
      },
      {
        name: "end_time",
        type: "i64",
      },
      {
        name: "organization_total_funded",
        type: "u64",
      },
      {
        name: "timestamp",
        type: "i64",
      },
    ],
  },
  {
    name: "WithdrawalCompleted",
    discriminator: [190, 43, 125, 91, 115, 50, 166, 172],
    fields: [
      {
        name: "organization",
        type: "pubkey",
      },
      {
        name: "stream",
        type: "pubkey",
      },
      {
        name: "tranche",
        type: "pubkey",
      },
      {
        name: "employee",
        type: "pubkey",
      },
      {
        name: "destination",
        type: "pubkey",
      },
      {
        name: "amount",
        type: "u64",
      },
      {
        name: "tranche_withdrawn",
        type: "u64",
      },
      {
        name: "organization_total_withdrawn",
        type: "u64",
      },
      {
        name: "timestamp",
        type: "i64",
      },
    ],
  },
];
