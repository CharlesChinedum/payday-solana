import {
  appendTransactionMessageInstructions,
  createSolanaRpc,
  createTransactionMessage,
  getBase64EncodedWireTransaction,
  getSignatureFromTransaction,
  pipe,
  setTransactionMessageFeePayerSigner,
  setTransactionMessageLifetimeUsingBlockhash,
  signTransactionMessageWithSigners,
  type Instruction,
  type Signature,
  type TransactionSigner,
} from "@solana/kit";
import { findPaydayErrorCode, getPaydayError, type PaydayRpc } from "@payday/sdk";
import { publicEnv } from "./env";

export const rpc: PaydayRpc = createSolanaRpc(publicEnv.NEXT_PUBLIC_SOLANA_RPC_URL);
export const chain = `solana:${publicEnv.NEXT_PUBLIC_SOLANA_NETWORK}` as const;
export const usdcMint = publicEnv.NEXT_PUBLIC_USDC_MINT;

const cluster =
  publicEnv.NEXT_PUBLIC_SOLANA_NETWORK === "mainnet-beta"
    ? ""
    : `?cluster=${publicEnv.NEXT_PUBLIC_SOLANA_NETWORK}`;

export const explorerTx = (signature: string) =>
  `https://explorer.solana.com/tx/${signature}${cluster}`;
export const explorerAddress = (address: string) =>
  `https://explorer.solana.com/address/${address}${cluster}`;

/** Signs with the wallet, sends with preflight, and resolves only once the cluster confirms. */
export async function sendInstructions(
  signer: TransactionSigner,
  instructions: Instruction[],
): Promise<Signature> {
  const { value: blockhash } = await rpc.getLatestBlockhash({ commitment: "confirmed" }).send();
  const message = pipe(
    createTransactionMessage({ version: 0 }),
    (m) => setTransactionMessageFeePayerSigner(signer, m),
    (m) => setTransactionMessageLifetimeUsingBlockhash(blockhash, m),
    (m) => appendTransactionMessageInstructions(instructions, m),
  );
  const signed = await signTransactionMessageWithSigners(message);
  const signature = getSignatureFromTransaction(signed);
  await rpc
    .sendTransaction(getBase64EncodedWireTransaction(signed), {
      encoding: "base64",
      preflightCommitment: "confirmed",
    })
    .send();

  for (let attempt = 0; attempt < 60; attempt++) {
    const { value } = await rpc.getSignatureStatuses([signature]).send();
    const status = value[0];
    if (status?.err) {
      throw Object.assign(new Error("Transaction failed on chain"), { cause: status.err });
    }
    if (status?.confirmationStatus === "confirmed" || status?.confirmationStatus === "finalized") {
      return signature;
    }
    const height = await rpc.getBlockHeight({ commitment: "confirmed" }).send();
    if (height > blockhash.lastValidBlockHeight) break;
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  throw new Error(`Transaction ${signature} was not confirmed in time. Check the explorer.`);
}

/** Program errors become their IDL message; anything else keeps its own message. */
export function describeError(error: unknown): string {
  const code = findPaydayErrorCode(error);
  if (code !== undefined) {
    const known = getPaydayError(code);
    if (known) return `${known.msg} (${known.name}, ${code})`;
  }
  if (error instanceof Error) return error.message;
  return String(error);
}

/** Chain time: the block time of the latest slot, falling back to the local clock. */
export async function fetchChainTime(): Promise<{ chain: bigint; local: number }> {
  const local = Date.now();
  try {
    const slot = await rpc.getSlot().send();
    const time = await rpc.getBlockTime(slot).send();
    if (time !== null) return { chain: BigInt(time), local };
  } catch {
    // Block time is unavailable for very recent slots on some nodes; the local clock is close.
  }
  return { chain: BigInt(Math.floor(local / 1000)), local };
}
