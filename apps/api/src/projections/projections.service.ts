import { Injectable } from "@nestjs/common";
import type { Prisma } from "../generated/prisma/client.js";
import { PrismaService } from "../prisma/prisma.service.js";
import type { EventsQuery } from "./schemas.js";

/**
 * Reads the indexed projections. These are a convenience view of chain state, never the
 * authority for balances (threat B-02): clients must read the accounts before moving funds.
 */
@Injectable()
export class ProjectionsService {
  constructor(private readonly prisma: PrismaService) {}

  findOrganization(address: string) {
    return this.prisma.organization.findUnique({ where: { address } });
  }

  async findStreams(where: Prisma.StreamWhereInput) {
    const streams = await this.prisma.stream.findMany({
      where,
      orderBy: { chainCreatedAt: "asc" },
    });
    const tranches = await this.prisma.tranche.findMany({
      where: { stream: { in: streams.map((stream) => stream.address) } },
      orderBy: { trancheIndex: "asc" },
    });
    return streams.map((stream) => ({
      ...stream,
      tranches: tranches.filter((tranche) => tranche.stream === stream.address),
    }));
  }

  async findEvents(where: Prisma.ChainEventWhereInput, { limit, before }: EventsQuery) {
    const rows = await this.prisma.chainEvent.findMany({
      where: before === undefined ? where : { AND: [where, { id: { lt: before } }] },
      orderBy: { id: "desc" },
      take: limit + 1,
    });
    const page = rows.slice(0, limit);
    return {
      events: page,
      nextCursor: rows.length > limit ? (page.at(-1)?.id.toString() ?? null) : null,
    };
  }
}
