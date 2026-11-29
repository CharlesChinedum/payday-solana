// One-shot: initialise Payday's PlatformConfig on a cluster, pinning the settlement mint.
// The signer must be the program's upgrade authority (ADR-0011).
// Usage: node scripts/devnet/initialize-platform.mjs [rpcUrl] [keypairPath] [mint]
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { homedir } from "node:os";

const require = createRequire(new URL("../../packages/validation/package.json", import.meta.url));
const kit = await import(require.resolve("@solana/kit"));
const {
  AccountRole,
  address,
  appendTransactionMessageInstruction,
  createKeyPairSignerFromBytes,
  createSolanaRpc,
  createTransactionMessage,
  getAddressEncoder,
  getBase64EncodedWireTransaction,
  getProgramDerivedAddress,
  getSignatureFromTransaction,
  pipe,
  setTransactionMessageFeePayerSigner,
  setTransactionMessageLifetimeUsingBlockhash,
  signTransactionMessageWithSigners,
} = kit;

const rpcUrl = process.argv[2] ?? "https://api.devnet.solana.com";
const keypairPath = process.argv[3] ?? `${homedir()}/.config/solana/id.json`;
const mint = address(process.argv[4] ?? "4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU");

const PROGRAM = address("5pgGKjLiJMAmp4LEKfSoHagmEsrxWtC3FqWxmN4pCrAi");
const LOADER = address("BPFLoaderUpgradeab1e11111111111111111111111");
const TOKEN = address("TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA");
const SYSTEM = address("11111111111111111111111111111111");
const idl = JSON.parse(
  readFileSync(new URL("../../packages/sdk/src/idl/payday.json", import.meta.url)),
);
const discriminator = idl.instructions.find((i) => i.name === "initialize_platform").discriminator;

const rpc = createSolanaRpc(rpcUrl);
const signer = await createKeyPairSignerFromBytes(
  new Uint8Array(JSON.parse(readFileSync(keypairPath, "utf8"))),
);
const [platformConfig] = await getProgramDerivedAddress({
  programAddress: PROGRAM,
  seeds: ["platform_config"],
});
const [programData] = await getProgramDerivedAddress({
  programAddress: LOADER,
  seeds: [getAddressEncoder().encode(PROGRAM)],
});

const existing = await rpc.getAccountInfo(platformConfig, { encoding: "base64" }).send();
if (existing.value) {
  console.log(`PlatformConfig ${platformConfig} already exists; nothing to do.`);
  process.exit(0);
}

const instruction = {
  programAddress: PROGRAM,
  accounts: [
    { address: signer.address, role: AccountRole.WRITABLE_SIGNER, signer },
    { address: platformConfig, role: AccountRole.WRITABLE },
    { address: PROGRAM, role: AccountRole.READONLY },
    { address: programData, role: AccountRole.READONLY },
    { address: mint, role: AccountRole.READONLY },
    { address: TOKEN, role: AccountRole.READONLY },
    { address: SYSTEM, role: AccountRole.READONLY },
  ],
  data: new Uint8Array(discriminator),
};

const { value: blockhash } = await rpc.getLatestBlockhash({ commitment: "confirmed" }).send();
const message = pipe(
  createTransactionMessage({ version: 0 }),
  (m) => setTransactionMessageFeePayerSigner(signer, m),
  (m) => setTransactionMessageLifetimeUsingBlockhash(blockhash, m),
  (m) => appendTransactionMessageInstruction(instruction, m),
);
const tx = await signTransactionMessageWithSigners(message);
const signature = getSignatureFromTransaction(tx);
await rpc
  .sendTransaction(getBase64EncodedWireTransaction(tx), {
    encoding: "base64",
    preflightCommitment: "confirmed",
  })
  .send();

for (let i = 0; i < 60; i++) {
  const { value } = await rpc.getSignatureStatuses([signature]).send();
  const status = value[0];
  if (status?.err)
    throw new Error(`initialize_platform failed: ${JSON.stringify(status.err)} (${signature})`);
  if (status?.confirmationStatus === "confirmed" || status?.confirmationStatus === "finalized") {
    console.log(
      `PlatformConfig ${platformConfig} initialised with mint ${mint}. Signature: ${signature}`,
    );
    process.exit(0);
  }
  await new Promise((r) => setTimeout(r, 1000));
}
throw new Error(`Not confirmed within 60 s: ${signature}`);
