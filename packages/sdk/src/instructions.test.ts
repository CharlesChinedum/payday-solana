import { AccountRole, address, createNoopSigner, type Instruction } from "@solana/kit";
import { describe, expect, it } from "vitest";
import idl from "./idl/payday.json" with { type: "json" };
import type { Organization, Stream, Tranche } from "./accounts.js";
import { DEVNET_USDC_MINT } from "./constants.js";
import {
  getCreateOrganizationInstruction,
  getCreateStreamInstruction,
  getFundTrancheInstruction,
  getWithdrawInstruction,
} from "./instructions.js";

const signer = createNoopSigner(address("4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU"));
const other = address("11111111111111111111111111111111");
const org = { vault: other, nextStreamId: 0n } as Organization;
const stream = { nextTrancheIndex: 0n } as Stream;

type IdlAccount = { name: string; writable?: boolean; signer?: boolean; address?: string };

function expectMatchesIdl(name: string, ix: Instruction, dataLength: number) {
  const spec = idl.instructions.find((i) => i.name === name);
  if (!spec) throw new Error(`no ${name} in IDL`);
  const accounts = ix.accounts ?? [];
  expect(accounts).toHaveLength(spec.accounts.length);
  (spec.accounts as IdlAccount[]).forEach((a, i) => {
    const role = accounts[i]?.role;
    const writable = role === AccountRole.WRITABLE || role === AccountRole.WRITABLE_SIGNER;
    const isSigner = role === AccountRole.READONLY_SIGNER || role === AccountRole.WRITABLE_SIGNER;
    expect([a.name, writable, isSigner]).toEqual([a.name, !!a.writable, !!a.signer]);
    if (a.address) expect(accounts[i]?.address).toBe(a.address);
  });
  expect(Array.from(ix.data?.slice(0, 8) ?? [])).toEqual(spec.discriminator);
  expect(ix.data?.length).toBe(dataLength);
}

describe("instruction builders follow the IDL account order", () => {
  it("create_organization", async () => {
    const { instruction } = await getCreateOrganizationInstruction({
      authority: signer,
      organizationId: 1n,
      usdcMint: DEVNET_USDC_MINT,
    });
    expectMatchesIdl("create_organization", instruction, 16);
  });

  it("create_stream", async () => {
    const { instruction } = await getCreateStreamInstruction({
      authority: signer,
      organizationAddress: other,
      organization: org,
      employee: other,
    });
    expectMatchesIdl("create_stream", instruction, 40);
  });

  it("fund_tranche", async () => {
    const { instruction } = await getFundTrancheInstruction({
      authority: signer,
      organizationAddress: other,
      organization: org,
      streamAddress: other,
      stream,
      usdcMint: DEVNET_USDC_MINT,
      amount: 1n,
      startTime: 1n,
      endTime: 100n,
    });
    expectMatchesIdl("fund_tranche", instruction, 32);
  });

  it("withdraw", async () => {
    const instruction = await getWithdrawInstruction({
      employee: signer,
      organizationAddress: other,
      organization: org,
      streamAddress: other,
      trancheAddress: other,
      tranche: {} as Tranche,
      usdcMint: DEVNET_USDC_MINT,
      amount: 1n,
    });
    expectMatchesIdl("withdraw", instruction, 16);
  });
});
