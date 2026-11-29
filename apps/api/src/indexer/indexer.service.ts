import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from "@nestjs/common";
import { type Address, createSolanaRpc, type Signature } from "@solana/kit";
import { API_ENV, type ApiEnv } from "../config/env.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { recordEvent } from "./projector.js";
import { extractPaydayEvents, type JsonTransaction } from "./transaction-events.js";

const PAGE_LIMIT = 1000;
const MAX_BACKOFF_MS = 60_000;

/** The RPC calls the indexer makes, so tests can substitute a fake. */
export interface IndexerRpc {
  getSignatures(
    programId: string,
    options: { until?: string; before?: string; limit: number },
  ): Promise<readonly { signature: string; slot: bigint; err: unknown }[]>;
  getTransaction(signature: string): Promise<JsonTransaction | null>;
}

export const INDEXER_RPC = Symbol("INDEXER_RPC");

export function createIndexerRpc(url: string): IndexerRpc {
  const rpc = createSolanaRpc(url);
  return {
    getSignatures: (programId, { until, before, limit }) =>
      rpc
        .getSignaturesForAddress(programId as Address, {
          commitment: "confirmed",
          limit,
          ...(until ? { until: until as Signature } : {}),
          ...(before ? { before: before as Signature } : {}),
        })
        .send(),
    getTransaction: async (signature) =>
      (await rpc
        .getTransaction(signature as Signature, {
          commitment: "confirmed",
          encoding: "json",
          maxSupportedTransactionVersion: 0,
        })
        .send()) as unknown as JsonTransaction | null,
  };
}

/**
 * Polls the program's signatures from the stored cursor, oldest first, decodes the Payday events
 * of each confirmed successful transaction, and updates the projections and cursor in one
 * database transaction per chain transaction. Restarting resumes from the cursor (threat B-01).
 */
@Injectable()
export class IndexerService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(IndexerService.name);
  private timer: NodeJS.Timeout | undefined;
  private stopped = false;
  private failures = 0;

  constructor(
    @Inject(API_ENV) private readonly env: ApiEnv,
    private readonly prisma: PrismaService,
    @Inject(INDEXER_RPC) private readonly rpc: IndexerRpc,
  ) {}

  private get cursorId(): string {
    return `payday:${this.env.PAYDAY_PROGRAM_ID}`;
  }

  onApplicationBootstrap(): void {
    if (!this.env.INDEXER_ENABLED) {
      this.logger.log("Indexer disabled (INDEXER_ENABLED=false)");
      return;
    }
    this.logger.log(
      `Indexing ${this.env.PAYDAY_PROGRAM_ID} every ${this.env.INDEXER_POLL_INTERVAL_MS} ms`,
    );
    this.schedule(0);
  }

  onModuleDestroy(): void {
    this.stopped = true;
    clearTimeout(this.timer);
  }

  private schedule(delayMs: number): void {
    if (this.stopped) return;
    this.timer = setTimeout(() => void this.tick(), delayMs);
  }

  private async tick(): Promise<void> {
    try {
      await this.pollOnce();
      this.failures = 0;
      this.schedule(this.env.INDEXER_POLL_INTERVAL_MS);
    } catch (error) {
      this.failures += 1;
      const delay = Math.min(
        this.env.INDEXER_POLL_INTERVAL_MS * 2 ** this.failures,
        MAX_BACKOFF_MS,
      );
      this.logger.warn(
        `Indexer poll failed (attempt ${this.failures}), retrying in ${delay} ms: ${(error as Error).message}`,
      );
      this.schedule(delay);
    }
  }

  /** One pass: every new signature since the cursor. Returns how many transactions were processed. */
  async pollOnce(): Promise<number> {
    const cursor = await this.prisma.indexerCursor.findUnique({ where: { id: this.cursorId } });
    const pending = await this.newSignaturesSince(cursor?.lastSignature ?? undefined);
    let processed = 0;
    for (const entry of pending) {
      if (this.stopped) break;
      if (entry.err === null) {
        const tx = await this.rpc.getTransaction(entry.signature);
        // Not yet visible at `confirmed` on this RPC node: stop here and retry next poll.
        if (!tx) break;
        await this.processTransaction(entry.signature, tx);
      } else {
        await this.advanceCursor(this.prisma, entry.signature, entry.slot);
      }
      processed += 1;
    }
    return processed;
  }

  /** Records a transaction's events and moves the cursor past it, atomically. */
  async processTransaction(signature: string, tx: JsonTransaction): Promise<number> {
    const slot = BigInt(tx.slot);
    const blockTime = tx.blockTime === null ? null : new Date(Number(tx.blockTime) * 1000);
    const events = extractPaydayEvents(tx, this.env.PAYDAY_PROGRAM_ID);
    return this.prisma.$transaction(async (db) => {
      let recorded = 0;
      for (const event of events) {
        if (await recordEvent(db, { signature, slot, blockTime }, event)) recorded += 1;
      }
      await this.advanceCursor(db, signature, slot);
      return recorded;
    });
  }

  private async advanceCursor(
    db: Pick<PrismaService, "indexerCursor">,
    signature: string,
    slot: bigint,
  ): Promise<void> {
    // A late redelivery of an older transaction must not move the cursor backwards.
    const current = await db.indexerCursor.findUnique({ where: { id: this.cursorId } });
    if (current?.lastSlot != null && current.lastSlot > slot) return;
    await db.indexerCursor.upsert({
      where: { id: this.cursorId },
      create: { id: this.cursorId, lastSignature: signature, lastSlot: slot },
      update: { lastSignature: signature, lastSlot: slot },
    });
  }

  /** Pages back from the newest signature to the cursor, then returns them oldest first. */
  private async newSignaturesSince(until: string | undefined) {
    const collected: { signature: string; slot: bigint; err: unknown }[] = [];
    let before: string | undefined;
    for (;;) {
      const page = await this.rpc.getSignatures(this.env.PAYDAY_PROGRAM_ID, {
        until,
        before,
        limit: PAGE_LIMIT,
      });
      collected.push(...page);
      if (page.length < PAGE_LIMIT) break;
      before = page.at(-1)?.signature;
    }
    return collected.reverse();
  }
}
