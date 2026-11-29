import { address, type Address } from "@solana/kit";
import idl from "./idl/payday.json" with { type: "json" };

export const PAYDAY_PROGRAM_ADDRESS: Address = address(idl.address);
export const TOKEN_PROGRAM_ADDRESS = address("TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA");
export const ASSOCIATED_TOKEN_PROGRAM_ADDRESS = address(
  "ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL",
);
export const SYSTEM_PROGRAM_ADDRESS = address("11111111111111111111111111111111");
export const DEVNET_USDC_MINT = address("4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU");

function idlConstant(name: string): bigint {
  const constant = idl.constants.find((c) => c.name === name);
  if (!constant) throw new Error(`IDL constant ${name} is missing`);
  return BigInt(constant.value);
}

/** Tranche schedule bounds (ADR-0012), read from the IDL so they never drift from the program. */
export const MIN_TRANCHE_DURATION_SECONDS = idlConstant("MIN_TRANCHE_DURATION_SECONDS");
export const MAX_TRANCHE_DURATION_SECONDS = idlConstant("MAX_TRANCHE_DURATION_SECONDS");
export const MAX_TRANCHE_START_DELAY_SECONDS = idlConstant("MAX_TRANCHE_START_DELAY_SECONDS");
export const MAX_TRANCHE_BACKDATE_SECONDS = idlConstant("MAX_TRANCHE_BACKDATE_SECONDS");

type IdlEntry = { name: string; discriminator: number[] };

function discriminatorOf(list: IdlEntry[], name: string): Uint8Array {
  const entry = list.find((e) => e.name === name);
  if (!entry) throw new Error(`IDL entry ${name} is missing`);
  return Uint8Array.from(entry.discriminator);
}

export const ACCOUNT_DISCRIMINATORS = {
  PlatformConfig: discriminatorOf(idl.accounts, "PlatformConfig"),
  Organization: discriminatorOf(idl.accounts, "Organization"),
  Stream: discriminatorOf(idl.accounts, "Stream"),
  Tranche: discriminatorOf(idl.accounts, "Tranche"),
} as const;

export const INSTRUCTION_DISCRIMINATORS = {
  createOrganization: discriminatorOf(idl.instructions, "create_organization"),
  createStream: discriminatorOf(idl.instructions, "create_stream"),
  fundTranche: discriminatorOf(idl.instructions, "fund_tranche"),
  withdraw: discriminatorOf(idl.instructions, "withdraw"),
} as const;

/**
 * Byte offsets for getProgramAccounts memcmp filters, from the IDL layouts: an 8-byte
 * discriminator, then the fields in order (a pubkey is 32 bytes).
 */
export const MEMCMP_OFFSETS = {
  organizationCreator: 8n,
  organizationAuthority: 40n,
  streamOrganization: 8n,
  streamEmployee: 40n,
  trancheOrganization: 8n,
  trancheStream: 40n,
  trancheEmployee: 72n,
} as const;
