import {
  getAddressDecoder,
  getBooleanDecoder,
  getI64Decoder,
  getNullableDecoder,
  getStructDecoder,
  getU64Decoder,
  getU8Decoder,
  type Address,
  type Decoder,
} from "@solana/kit";
import { ACCOUNT_DISCRIMINATORS } from "./constants.js";

export type PlatformConfig = {
  authority: Address;
  usdcMint: Address;
  tokenProgram: Address;
  paused: boolean;
  bump: number;
};

export type Organization = {
  creator: Address;
  authority: Address;
  organizationId: bigint;
  vault: Address;
  totalFunded: bigint;
  totalWithdrawn: bigint;
  totalRefunded: bigint;
  nextStreamId: bigint;
  active: boolean;
  createdAt: bigint;
  bump: number;
  vaultAuthorityBump: number;
};

export type Stream = {
  organization: Address;
  employee: Address;
  streamId: bigint;
  nextTrancheIndex: bigint;
  lastTrancheEndTime: bigint;
  createdAt: bigint;
  cancelledAt: bigint | null;
  bump: number;
};

export type Tranche = {
  organization: Address;
  stream: Address;
  employee: Address;
  trancheIndex: bigint;
  amount: bigint;
  withdrawn: bigint;
  refunded: bigint;
  startTime: bigint;
  endTime: bigint;
  cancelledAt: bigint | null;
  createdAt: bigint;
  bump: number;
};

const pubkey = getAddressDecoder();
const u64 = getU64Decoder();
const i64 = getI64Decoder();
const u8 = getU8Decoder();
const bool = getBooleanDecoder();
/** Borsh Option<i64>: a u8 tag, then the value only when present. */
const optionI64 = getNullableDecoder(i64);

const platformConfigDecoder = getStructDecoder([
  ["authority", pubkey],
  ["usdcMint", pubkey],
  ["tokenProgram", pubkey],
  ["paused", bool],
  ["bump", u8],
]) as Decoder<PlatformConfig>;

const organizationDecoder = getStructDecoder([
  ["creator", pubkey],
  ["authority", pubkey],
  ["organizationId", u64],
  ["vault", pubkey],
  ["totalFunded", u64],
  ["totalWithdrawn", u64],
  ["totalRefunded", u64],
  ["nextStreamId", u64],
  ["active", bool],
  ["createdAt", i64],
  ["bump", u8],
  ["vaultAuthorityBump", u8],
]) as Decoder<Organization>;

const streamDecoder = getStructDecoder([
  ["organization", pubkey],
  ["employee", pubkey],
  ["streamId", u64],
  ["nextTrancheIndex", u64],
  ["lastTrancheEndTime", i64],
  ["createdAt", i64],
  ["cancelledAt", optionI64],
  ["bump", u8],
]) as Decoder<Stream>;

const trancheDecoder = getStructDecoder([
  ["organization", pubkey],
  ["stream", pubkey],
  ["employee", pubkey],
  ["trancheIndex", u64],
  ["amount", u64],
  ["withdrawn", u64],
  ["refunded", u64],
  ["startTime", i64],
  ["endTime", i64],
  ["cancelledAt", optionI64],
  ["createdAt", i64],
  ["bump", u8],
]) as Decoder<Tranche>;

function decodeWith<T>(name: keyof typeof ACCOUNT_DISCRIMINATORS, decoder: Decoder<T>) {
  const expected = ACCOUNT_DISCRIMINATORS[name];
  return (data: Uint8Array): T => {
    if (data.length < 8 || expected.some((byte, i) => data[i] !== byte)) {
      throw new Error(`Account data is not a ${name}: discriminator mismatch`);
    }
    return decoder.decode(data, 8);
  };
}

export const decodePlatformConfig = decodeWith("PlatformConfig", platformConfigDecoder);
export const decodeOrganization = decodeWith("Organization", organizationDecoder);
export const decodeStream = decodeWith("Stream", streamDecoder);
export const decodeTranche = decodeWith("Tranche", trancheDecoder);
