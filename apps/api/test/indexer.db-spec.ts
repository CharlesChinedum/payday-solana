// Integration test against a real PostgreSQL with the migrations applied. Runs only when
// TEST_DATABASE_URL is set, e.g.
//   TEST_DATABASE_URL=postgresql://payday:payday@localhost:5432/payday pnpm test
// It deletes every row in the indexer tables of that database.
import { loadApiEnv } from "../src/config/env.js";
import type { IndexerRpc } from "../src/indexer/indexer.service.js";
import { IndexerService } from "../src/indexer/indexer.service.js";
import { PrismaService } from "../src/prisma/prisma.service.js";
import { ProjectionsService } from "../src/projections/projections.service.js";
import {
  EMPLOYEE,
  ORG,
  PROGRAM_ID,
  organizationCreated,
  paydayTransaction,
  streamCreated,
  TRANCHE,
  trancheFunded,
  withdrawalCompleted,
} from "./fixtures.js";

const url = process.env.TEST_DATABASE_URL;

describe.skipIf(!url)("indexer against PostgreSQL", () => {
  const env = loadApiEnv({
    // The describe body runs even when skipped, so the env must parse without a database.
    DATABASE_URL: url ?? "postgresql://localhost/unused",
    SOLANA_NETWORK: "devnet",
    SOLANA_RPC_URL: "http://127.0.0.1:1",
    PAYDAY_PROGRAM_ID: PROGRAM_ID,
    USDC_MINT_ADDRESS: "4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU",
    AUTH_SECRET: "a".repeat(32),
  });
  const prisma = new PrismaService(env);
  const transactions = new Map([
    [
      "sig-1",
      paydayTransaction([organizationCreated(), streamCreated(), trancheFunded()], { slot: 10n }),
    ],
    ["sig-2", paydayTransaction([withdrawalCompleted(1_000_000n, 1_000_000n)], { slot: 11n })],
    ["sig-3", paydayTransaction([withdrawalCompleted(500_000n, 1_500_000n)], { slot: 12n })],
  ]);
  const transaction = (signature: string) => {
    const tx = transactions.get(signature);
    if (!tx) throw new Error(`No fixture for ${signature}`);
    return tx;
  };
  const rpc: IndexerRpc = {
    // Newest first, as the RPC returns them; honours `until`.
    getSignatures: async (_program, { until }) => {
      const all = ["sig-3", "sig-2", "sig-1"];
      const stop = until ? all.indexOf(until) : all.length;
      return all
        .slice(0, stop)
        .map((signature, i) => ({ signature, slot: BigInt(12 - i), err: null }));
    },
    getTransaction: async (signature) => transactions.get(signature) ?? null,
  };
  const indexer = new IndexerService(env, prisma, rpc);
  const projections = new ProjectionsService(prisma);

  beforeEach(async () => {
    await prisma.$executeRawUnsafe(
      "TRUNCATE chain_events, organizations, streams, tranches, indexer_cursor RESTART IDENTITY",
    );
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("indexes events, projects balances and resumes from the cursor", async () => {
    expect(await indexer.pollOnce()).toBe(3);
    expect(await indexer.pollOnce()).toBe(0);

    const organization = await projections.findOrganization(ORG);
    expect(organization?.totalFunded.toFixed(0)).toBe("3000000000");
    expect(organization?.totalWithdrawn.toFixed(0)).toBe("1500000");

    const [stream] = await projections.findStreams({ employee: EMPLOYEE });
    expect(stream?.tranches.map((t) => [t.address, t.withdrawn.toFixed(0)])).toEqual([
      [TRANCHE, "1500000"],
    ]);

    const page = await projections.findEvents({ organization: ORG }, { limit: 2 });
    expect(page.events.map((event) => event.name)).toEqual([
      "WithdrawalCompleted",
      "WithdrawalCompleted",
    ]);
    expect(page.nextCursor).not.toBeNull();
    const rest = await projections.findEvents(
      { organization: ORG },
      { limit: 10, before: BigInt(String(page.nextCursor)) },
    );
    expect(rest.events.map((event) => event.name)).toEqual([
      "TrancheFunded",
      "StreamCreated",
      "OrganizationCreated",
    ]);
    expect(rest.nextCursor).toBeNull();
  });

  it("records a redelivered event once and does not re-apply it", async () => {
    await indexer.processTransaction("sig-1", transaction("sig-1"));
    await indexer.processTransaction("sig-2", transaction("sig-2"));
    await indexer.processTransaction("sig-3", transaction("sig-3"));
    // An old delivery of sig-2 arrives again after sig-3.
    expect(await indexer.processTransaction("sig-2", transaction("sig-2"))).toBe(0);

    expect(await prisma.chainEvent.count({ where: { signature: "sig-2" } })).toBe(1);
    const cursor = await prisma.indexerCursor.findFirst();
    expect(cursor?.lastSignature).toBe("sig-3");
    expect(await prisma.chainEvent.count()).toBe(5);
    const tranche = await prisma.tranche.findUnique({ where: { address: TRANCHE } });
    expect(tranche?.withdrawn.toFixed(0)).toBe("1500000");
  });
});
