import {
  getAddressEncoder,
  getProgramDerivedAddress,
  getU64Encoder,
  type Address,
} from "@solana/kit";
import {
  ASSOCIATED_TOKEN_PROGRAM_ADDRESS,
  PAYDAY_PROGRAM_ADDRESS,
  TOKEN_PROGRAM_ADDRESS,
} from "./constants.js";

const text = new TextEncoder();
const addressEncoder = getAddressEncoder();
const u64Encoder = getU64Encoder();

const key = (value: Address) => addressEncoder.encode(value);
const le64 = (value: bigint) => u64Encoder.encode(value);

async function pda(
  seeds: (string | ReadonlyUint8Array)[],
  programAddress: Address = PAYDAY_PROGRAM_ADDRESS,
): Promise<Address> {
  const [found] = await getProgramDerivedAddress({
    programAddress,
    seeds: seeds.map((s) => (typeof s === "string" ? text.encode(s) : s)),
  });
  return found;
}

type ReadonlyUint8Array = ReturnType<typeof addressEncoder.encode>;

export const findPlatformConfigPda = () => pda(["platform_config"]);

export const findOrganizationPda = (creator: Address, organizationId: bigint) =>
  pda(["organization", key(creator), le64(organizationId)]);

export const findVaultAuthorityPda = (organization: Address) =>
  pda(["vault_authority", key(organization)]);

export const findStreamPda = (organization: Address, streamId: bigint) =>
  pda(["stream", key(organization), le64(streamId)]);

export const findTranchePda = (stream: Address, trancheIndex: bigint) =>
  pda(["tranche", key(stream), le64(trancheIndex)]);

export const findEventAuthorityPda = () => pda(["__event_authority"]);

export const findAssociatedTokenAddress = (
  owner: Address,
  mint: Address,
  tokenProgram: Address = TOKEN_PROGRAM_ADDRESS,
) => pda([key(owner), key(tokenProgram), key(mint)], ASSOCIATED_TOKEN_PROGRAM_ADDRESS);

/** The vault is the vault authority's associated token account for the settlement mint. */
export async function findVaultAddress(organization: Address, mint: Address): Promise<Address> {
  return findAssociatedTokenAddress(await findVaultAuthorityPda(organization), mint);
}
