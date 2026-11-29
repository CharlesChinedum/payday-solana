-- CreateTable
CREATE TABLE "organizations" (
    "address" TEXT NOT NULL,
    "organization_id" DECIMAL(20,0) NOT NULL,
    "creator" TEXT NOT NULL,
    "authority" TEXT NOT NULL,
    "vault" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "total_funded" DECIMAL(20,0) NOT NULL DEFAULT 0,
    "total_withdrawn" DECIMAL(20,0) NOT NULL DEFAULT 0,
    "total_refunded" DECIMAL(20,0) NOT NULL DEFAULT 0,
    "chain_created_at" TIMESTAMP(3) NOT NULL,
    "last_event_slot" BIGINT NOT NULL,
    "indexed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "organizations_pkey" PRIMARY KEY ("address")
);

-- CreateTable
CREATE TABLE "streams" (
    "address" TEXT NOT NULL,
    "organization" TEXT NOT NULL,
    "employee" TEXT NOT NULL,
    "stream_id" DECIMAL(20,0) NOT NULL,
    "cancelled_at" TIMESTAMP(3),
    "chain_created_at" TIMESTAMP(3) NOT NULL,
    "last_event_slot" BIGINT NOT NULL,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "streams_pkey" PRIMARY KEY ("address")
);

-- CreateTable
CREATE TABLE "tranches" (
    "address" TEXT NOT NULL,
    "stream" TEXT NOT NULL,
    "organization" TEXT NOT NULL,
    "employee" TEXT NOT NULL,
    "tranche_index" DECIMAL(20,0) NOT NULL,
    "amount" DECIMAL(20,0) NOT NULL,
    "start_time" TIMESTAMP(3) NOT NULL,
    "end_time" TIMESTAMP(3) NOT NULL,
    "withdrawn" DECIMAL(20,0) NOT NULL DEFAULT 0,
    "refunded" DECIMAL(20,0) NOT NULL DEFAULT 0,
    "vested_at_cancellation" DECIMAL(20,0),
    "cancelled_at" TIMESTAMP(3),
    "funded_at" TIMESTAMP(3) NOT NULL,
    "last_event_slot" BIGINT NOT NULL,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "tranches_pkey" PRIMARY KEY ("address")
);

-- CreateTable
CREATE TABLE "chain_events" (
    "id" BIGSERIAL NOT NULL,
    "signature" TEXT NOT NULL,
    "instruction_index" INTEGER NOT NULL,
    "event_index" INTEGER NOT NULL,
    "slot" BIGINT NOT NULL,
    "block_time" TIMESTAMP(3),
    "name" TEXT NOT NULL,
    "organization" TEXT,
    "stream" TEXT,
    "tranche" TEXT,
    "employee" TEXT,
    "data" JSONB NOT NULL,
    "indexed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "chain_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "indexer_cursor" (
    "id" TEXT NOT NULL,
    "last_signature" TEXT,
    "last_slot" BIGINT,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "indexer_cursor_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "employees" (
    "id" TEXT NOT NULL,
    "organization" TEXT NOT NULL,
    "wallet" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "employees_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "organizations_authority_idx" ON "organizations"("authority");

-- CreateIndex
CREATE INDEX "streams_organization_idx" ON "streams"("organization");

-- CreateIndex
CREATE INDEX "streams_employee_idx" ON "streams"("employee");

-- CreateIndex
CREATE INDEX "tranches_stream_idx" ON "tranches"("stream");

-- CreateIndex
CREATE INDEX "tranches_employee_idx" ON "tranches"("employee");

-- CreateIndex
CREATE INDEX "chain_events_organization_slot_idx" ON "chain_events"("organization", "slot" DESC);

-- CreateIndex
CREATE INDEX "chain_events_employee_slot_idx" ON "chain_events"("employee", "slot" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "chain_events_signature_instruction_index_event_index_key" ON "chain_events"("signature", "instruction_index", "event_index");

-- CreateIndex
CREATE INDEX "employees_wallet_idx" ON "employees"("wallet");

-- CreateIndex
CREATE UNIQUE INDEX "employees_organization_wallet_key" ON "employees"("organization", "wallet");
