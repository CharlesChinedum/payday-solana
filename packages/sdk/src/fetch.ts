import {
  getBase58Decoder,
  getBase64Encoder,
  type Address,
  type Base58EncodedBytes,
  type Rpc,
  type SolanaRpcApi,
} from "@solana/kit";
import {
  decodeOrganization,
  decodePlatformConfig,
  decodeStream,
  decodeTranche,
  type Organization,
  type PlatformConfig,
  type Stream,
  type Tranche,
} from "./accounts.js";
import { ACCOUNT_DISCRIMINATORS, MEMCMP_OFFSETS, PAYDAY_PROGRAM_ADDRESS } from "./constants.js";
import { findPlatformConfigPda } from "./pdas.js";

export type PaydayRpc = Rpc<SolanaRpcApi>;
export type WithAddress<T> = { address: Address; data: T };

const base58 = getBase58Decoder();
const base64 = getBase64Encoder();

const bytesOf = (encoded: string) => base64.encode(encoded) as Uint8Array;

async function fetchDecoded<T>(
  rpc: PaydayRpc,
  address: Address,
  decode: (data: Uint8Array) => T,
): Promise<T | null> {
  const { value } = await rpc.getAccountInfo(address, { encoding: "base64" }).send();
  if (!value) return null;
  return decode(bytesOf(value.data[0]));
}

export async function fetchPlatformConfig(
  rpc: PaydayRpc,
): Promise<WithAddress<PlatformConfig> | null> {
  const address = await findPlatformConfigPda();
  const data = await fetchDecoded(rpc, address, decodePlatformConfig);
  return data ? { address, data } : null;
}

export const fetchOrganization = (rpc: PaydayRpc, address: Address) =>
  fetchDecoded(rpc, address, decodeOrganization);
export const fetchStream = (rpc: PaydayRpc, address: Address) =>
  fetchDecoded(rpc, address, decodeStream);
export const fetchTranche = (rpc: PaydayRpc, address: Address) =>
  fetchDecoded(rpc, address, decodeTranche);

async function findAccounts<T>(
  rpc: PaydayRpc,
  kind: keyof typeof ACCOUNT_DISCRIMINATORS,
  decode: (data: Uint8Array) => T,
  offset: bigint,
  key: Address,
): Promise<WithAddress<T>[]> {
  const result = await rpc
    .getProgramAccounts(PAYDAY_PROGRAM_ADDRESS, {
      encoding: "base64",
      filters: [
        {
          memcmp: {
            offset: 0n,
            bytes: base58.decode(ACCOUNT_DISCRIMINATORS[kind]) as Base58EncodedBytes,
            encoding: "base58",
          },
        },
        { memcmp: { offset, bytes: key as unknown as Base58EncodedBytes, encoding: "base58" } },
      ],
    })
    .send();
  return result.map((entry) => ({
    address: entry.pubkey,
    data: decode(bytesOf(entry.account.data[0])),
  }));
}

export const findOrganizationsByAuthority = (rpc: PaydayRpc, authority: Address) =>
  findAccounts(
    rpc,
    "Organization",
    decodeOrganization,
    MEMCMP_OFFSETS.organizationAuthority,
    authority,
  );

export const findStreamsByOrganization = (rpc: PaydayRpc, organization: Address) =>
  findAccounts(rpc, "Stream", decodeStream, MEMCMP_OFFSETS.streamOrganization, organization);

export const findStreamsByEmployee = (rpc: PaydayRpc, employee: Address) =>
  findAccounts(rpc, "Stream", decodeStream, MEMCMP_OFFSETS.streamEmployee, employee);

export const findTranchesByStream = (rpc: PaydayRpc, stream: Address) =>
  findAccounts(rpc, "Tranche", decodeTranche, MEMCMP_OFFSETS.trancheStream, stream);

export const findTranchesByEmployee = (rpc: PaydayRpc, employee: Address) =>
  findAccounts(rpc, "Tranche", decodeTranche, MEMCMP_OFFSETS.trancheEmployee, employee);

/** SPL token account balance in base units, or null when the account does not exist. */
export async function fetchTokenBalance(
  rpc: PaydayRpc,
  tokenAccount: Address,
): Promise<bigint | null> {
  const { value } = await rpc.getAccountInfo(tokenAccount, { encoding: "base64" }).send();
  if (!value) return null;
  const data = bytesOf(value.data[0]);
  // SPL token account layout: mint (32), owner (32), amount u64 LE at offset 64.
  return new DataView(data.buffer, data.byteOffset, data.byteLength).getBigUint64(64, true);
}

export type { Organization, PlatformConfig, Stream, Tranche };
