import {
  AccountRole,
  getAddressEncoder,
  getI64Encoder,
  getU64Encoder,
  type AccountMeta,
  type AccountSignerMeta,
  type Address,
  type Instruction,
  type TransactionSigner,
} from "@solana/kit";
import {
  ASSOCIATED_TOKEN_PROGRAM_ADDRESS,
  INSTRUCTION_DISCRIMINATORS,
  PAYDAY_PROGRAM_ADDRESS,
  SYSTEM_PROGRAM_ADDRESS,
  TOKEN_PROGRAM_ADDRESS,
} from "./constants.js";
import {
  findAssociatedTokenAddress,
  findEventAuthorityPda,
  findOrganizationPda,
  findPlatformConfigPda,
  findStreamPda,
  findTranchePda,
  findVaultAddress,
  findVaultAuthorityPda,
} from "./pdas.js";
import type { Organization, Stream, Tranche } from "./accounts.js";

type Meta = AccountMeta | AccountSignerMeta;

const u64 = getU64Encoder();
const i64 = getI64Encoder();
const addressEncoder = getAddressEncoder();

const readonly = (address: Address): Meta => ({ address, role: AccountRole.READONLY });
const writable = (address: Address): Meta => ({ address, role: AccountRole.WRITABLE });
const signer = (s: TransactionSigner, isWritable: boolean): Meta => ({
  address: s.address,
  role: isWritable ? AccountRole.WRITABLE_SIGNER : AccountRole.READONLY_SIGNER,
  signer: s,
});

function data(discriminator: Uint8Array, ...parts: ArrayLike<number>[]): Uint8Array {
  const total = parts.reduce((sum, p) => sum + p.length, discriminator.length);
  const out = new Uint8Array(total);
  out.set(discriminator, 0);
  let offset = discriminator.length;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

/** Anchor event-CPI instructions take the event authority PDA and the program itself last. */
async function eventCpiAccounts(): Promise<Meta[]> {
  return [readonly(await findEventAuthorityPda()), readonly(PAYDAY_PROGRAM_ADDRESS)];
}

function instruction(accounts: Meta[], bytes: Uint8Array): Instruction {
  return { programAddress: PAYDAY_PROGRAM_ADDRESS, accounts, data: bytes };
}

export async function getCreateOrganizationInstruction(input: {
  authority: TransactionSigner;
  organizationId: bigint;
  usdcMint: Address;
}): Promise<{ instruction: Instruction; organization: Address }> {
  const organization = await findOrganizationPda(input.authority.address, input.organizationId);
  const vaultAuthority = await findVaultAuthorityPda(organization);
  const vault = await findVaultAddress(organization, input.usdcMint);
  const accounts: Meta[] = [
    signer(input.authority, true),
    readonly(await findPlatformConfigPda()),
    writable(organization),
    readonly(vaultAuthority),
    writable(vault),
    readonly(input.usdcMint),
    readonly(TOKEN_PROGRAM_ADDRESS),
    readonly(ASSOCIATED_TOKEN_PROGRAM_ADDRESS),
    readonly(SYSTEM_PROGRAM_ADDRESS),
    ...(await eventCpiAccounts()),
  ];
  return {
    organization,
    instruction: instruction(
      accounts,
      data(INSTRUCTION_DISCRIMINATORS.createOrganization, u64.encode(input.organizationId)),
    ),
  };
}

/** The new stream's id is the organisation's `next_stream_id`. */
export async function getCreateStreamInstruction(input: {
  authority: TransactionSigner;
  organizationAddress: Address;
  organization: Organization;
  employee: Address;
}): Promise<{ instruction: Instruction; stream: Address }> {
  const stream = await findStreamPda(input.organizationAddress, input.organization.nextStreamId);
  const accounts: Meta[] = [
    signer(input.authority, true),
    readonly(await findPlatformConfigPda()),
    writable(input.organizationAddress),
    writable(stream),
    readonly(SYSTEM_PROGRAM_ADDRESS),
    ...(await eventCpiAccounts()),
  ];
  return {
    stream,
    instruction: instruction(
      accounts,
      data(INSTRUCTION_DISCRIMINATORS.createStream, addressEncoder.encode(input.employee)),
    ),
  };
}

/** The new tranche's index is the stream's `next_tranche_index`. Source is the authority's ATA. */
export async function getFundTrancheInstruction(input: {
  authority: TransactionSigner;
  organizationAddress: Address;
  organization: Organization;
  streamAddress: Address;
  stream: Stream;
  usdcMint: Address;
  amount: bigint;
  startTime: bigint;
  endTime: bigint;
}): Promise<{ instruction: Instruction; tranche: Address }> {
  const tranche = await findTranchePda(input.streamAddress, input.stream.nextTrancheIndex);
  const source = await findAssociatedTokenAddress(input.authority.address, input.usdcMint);
  const accounts: Meta[] = [
    signer(input.authority, true),
    readonly(await findPlatformConfigPda()),
    writable(input.organizationAddress),
    writable(input.streamAddress),
    writable(tranche),
    writable(source),
    writable(input.organization.vault),
    readonly(input.usdcMint),
    readonly(TOKEN_PROGRAM_ADDRESS),
    readonly(SYSTEM_PROGRAM_ADDRESS),
    ...(await eventCpiAccounts()),
  ];
  return {
    tranche,
    instruction: instruction(
      accounts,
      data(
        INSTRUCTION_DISCRIMINATORS.fundTranche,
        u64.encode(input.amount),
        i64.encode(input.startTime),
        i64.encode(input.endTime),
      ),
    ),
  };
}

/** Withdraw to the employee's USDC ATA. Prepend `getCreateAtaIdempotentInstruction` if needed. */
export async function getWithdrawInstruction(input: {
  employee: TransactionSigner;
  organizationAddress: Address;
  organization: Organization;
  streamAddress: Address;
  trancheAddress: Address;
  tranche: Tranche;
  usdcMint: Address;
  amount: bigint;
}): Promise<Instruction> {
  const destination = await findAssociatedTokenAddress(input.employee.address, input.usdcMint);
  const accounts: Meta[] = [
    signer(input.employee, false),
    readonly(await findPlatformConfigPda()),
    writable(input.organizationAddress),
    readonly(input.streamAddress),
    writable(input.trancheAddress),
    readonly(await findVaultAuthorityPda(input.organizationAddress)),
    writable(input.organization.vault),
    writable(destination),
    readonly(input.usdcMint),
    readonly(TOKEN_PROGRAM_ADDRESS),
    ...(await eventCpiAccounts()),
  ];
  return instruction(accounts, data(INSTRUCTION_DISCRIMINATORS.withdraw, u64.encode(input.amount)));
}

/** Associated Token Program `CreateIdempotent` (instruction 1): a no-op if the ATA exists. */
export async function getCreateAtaIdempotentInstruction(input: {
  payer: TransactionSigner;
  owner: Address;
  mint: Address;
}): Promise<Instruction> {
  const ata = await findAssociatedTokenAddress(input.owner, input.mint);
  return {
    programAddress: ASSOCIATED_TOKEN_PROGRAM_ADDRESS,
    accounts: [
      signer(input.payer, true),
      writable(ata),
      readonly(input.owner),
      readonly(input.mint),
      readonly(SYSTEM_PROGRAM_ADDRESS),
      readonly(TOKEN_PROGRAM_ADDRESS),
    ],
    data: Uint8Array.of(1),
  };
}
