import type { Prisma } from "../generated/prisma/client.js";
import { type EventFieldValue, fieldsToJson } from "./event-decoder.js";
import type { LocatedEvent } from "./transaction-events.js";

type Tx = Prisma.TransactionClient;

export interface EventContext {
  signature: string;
  slot: bigint;
  blockTime: Date | null;
}

const str = (value: EventFieldValue): string => String(value);
const units = (value: EventFieldValue): string => (value as bigint).toString();
const seconds = (value: EventFieldValue): Date => new Date(Number(value as bigint) * 1000);
const optional = (value: EventFieldValue): string | null =>
  typeof value === "string" ? value : null;

/**
 * Records one event and, only if it is new, applies it to the projections. The insert into
 * chain_events is the idempotency gate (signature, instruction_index, event_index), so a
 * redelivered event changes nothing. Running totals come from the cumulative values the program
 * emits rather than being summed here, so even a missed event heals on the next one.
 * Returns true when the event was new.
 */
export async function recordEvent(
  tx: Tx,
  ctx: EventContext,
  event: LocatedEvent,
): Promise<boolean> {
  const f = event.fields;
  const { count } = await tx.chainEvent.createMany({
    data: [
      {
        signature: ctx.signature,
        instructionIndex: event.instructionIndex,
        eventIndex: event.eventIndex,
        slot: ctx.slot,
        blockTime: ctx.blockTime,
        name: event.name,
        organization: optional(f.organization),
        stream: optional(f.stream),
        tranche: optional(f.tranche),
        employee: optional(f.employee),
        data: fieldsToJson(f) as Prisma.InputJsonValue,
      },
    ],
    skipDuplicates: true,
  });
  if (count === 0) return false;
  await applyProjection(tx, ctx.slot, event);
  return true;
}

async function applyProjection(
  tx: Tx,
  slot: bigint,
  { name, fields: f }: LocatedEvent,
): Promise<void> {
  switch (name) {
    case "OrganizationCreated": {
      const data = {
        organizationId: units(f.organization_id),
        creator: str(f.creator),
        authority: str(f.authority),
        vault: str(f.vault),
        chainCreatedAt: seconds(f.timestamp),
        lastEventSlot: slot,
      };
      await tx.organization.upsert({
        where: { address: str(f.organization) },
        create: { address: str(f.organization), ...data },
        update: data,
      });
      return;
    }
    case "OrganizationStatusChanged":
      await tx.organization.updateMany({
        where: { address: str(f.organization) },
        data: { active: f.active as boolean, lastEventSlot: slot },
      });
      return;
    case "OrganizationAuthorityTransferred":
      await tx.organization.updateMany({
        where: { address: str(f.organization) },
        data: { authority: str(f.new_authority), lastEventSlot: slot },
      });
      return;
    case "StreamCreated": {
      const data = {
        organization: str(f.organization),
        employee: str(f.employee),
        streamId: units(f.stream_id),
        chainCreatedAt: seconds(f.timestamp),
        lastEventSlot: slot,
      };
      await tx.stream.upsert({
        where: { address: str(f.stream) },
        create: { address: str(f.stream), ...data },
        update: data,
      });
      return;
    }
    case "StreamCancelled":
      await tx.stream.updateMany({
        where: { address: str(f.stream) },
        data: { cancelledAt: seconds(f.cancelled_at), lastEventSlot: slot },
      });
      return;
    case "TrancheFunded": {
      const data = {
        stream: str(f.stream),
        organization: str(f.organization),
        employee: str(f.employee),
        trancheIndex: units(f.tranche_index),
        amount: units(f.amount),
        startTime: seconds(f.start_time),
        endTime: seconds(f.end_time),
        fundedAt: seconds(f.timestamp),
        lastEventSlot: slot,
      };
      await tx.tranche.upsert({
        where: { address: str(f.tranche) },
        create: { address: str(f.tranche), ...data },
        update: data,
      });
      await tx.organization.updateMany({
        where: { address: str(f.organization) },
        data: { totalFunded: units(f.organization_total_funded), lastEventSlot: slot },
      });
      return;
    }
    case "WithdrawalCompleted":
      await tx.tranche.updateMany({
        where: { address: str(f.tranche) },
        data: { withdrawn: units(f.tranche_withdrawn), lastEventSlot: slot },
      });
      await tx.organization.updateMany({
        where: { address: str(f.organization) },
        data: { totalWithdrawn: units(f.organization_total_withdrawn), lastEventSlot: slot },
      });
      return;
    case "TrancheCancelled":
      await tx.tranche.updateMany({
        where: { address: str(f.tranche) },
        data: {
          vestedAtCancellation: units(f.vested_at_cancellation),
          cancelledAt: seconds(f.cancelled_at),
          lastEventSlot: slot,
        },
      });
      return;
    case "RefundCompleted":
      await tx.tranche.updateMany({
        where: { address: str(f.tranche) },
        data: { refunded: units(f.tranche_refunded), lastEventSlot: slot },
      });
      await tx.organization.updateMany({
        where: { address: str(f.organization) },
        data: { totalRefunded: units(f.organization_total_refunded), lastEventSlot: slot },
      });
      return;
    default:
      // PlatformPauseChanged and future events are kept in chain_events only.
      return;
  }
}
