import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import type { App } from "supertest/types.js";
import { Prisma } from "../src/generated/prisma/client.js";
import {
  EmployeesController,
  OrganizationsController,
} from "../src/projections/projections.controller.js";
import { ProjectionsService } from "../src/projections/projections.service.js";
import { EMPLOYEE, ORG } from "./fixtures.js";

describe("projection routes", () => {
  let app: INestApplication<App>;
  const projections = {
    findOrganization: vi.fn(),
    findStreams: vi.fn(),
    findEvents: vi.fn(),
  };

  beforeEach(async () => {
    vi.resetAllMocks();
    const moduleRef = await Test.createTestingModule({
      controllers: [OrganizationsController, EmployeesController],
      providers: [{ provide: ProjectionsService, useValue: projections }],
    }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  it("rejects an invalid Solana address with 400 before touching the database", async () => {
    for (const path of [
      "/organizations/not-an-address",
      "/organizations/0OIl/streams",
      "/employees/abc/streams",
      "/employees/abc/events",
    ]) {
      const response = await request(app.getHttpServer()).get(path).expect(400);
      expect(response.body.issues[0].message).toBe("Not a valid Solana address");
    }
    expect(projections.findOrganization).not.toHaveBeenCalled();
    expect(projections.findStreams).not.toHaveBeenCalled();
    expect(projections.findEvents).not.toHaveBeenCalled();
  });

  it("rejects bad pagination", async () => {
    await request(app.getHttpServer()).get(`/organizations/${ORG}/events?limit=0`).expect(400);
    await request(app.getHttpServer()).get(`/organizations/${ORG}/events?limit=101`).expect(400);
    await request(app.getHttpServer()).get(`/organizations/${ORG}/events?before=-1`).expect(400);
    expect(projections.findEvents).not.toHaveBeenCalled();
  });

  it("returns 404 for an organisation that is not indexed", async () => {
    projections.findOrganization.mockResolvedValueOnce(null);
    await request(app.getHttpServer()).get(`/organizations/${ORG}`).expect(404);
  });

  it("serialises base units and bigints as decimal strings", async () => {
    projections.findOrganization.mockResolvedValueOnce({
      address: ORG,
      totalFunded: new Prisma.Decimal("18446744073709551615"),
      lastEventSlot: 9_007_199_254_740_993n,
      chainCreatedAt: new Date(1_764_000_000_000),
    });
    const response = await request(app.getHttpServer()).get(`/organizations/${ORG}`).expect(200);
    expect(response.body).toEqual({
      address: ORG,
      totalFunded: "18446744073709551615",
      lastEventSlot: "9007199254740993",
      chainCreatedAt: "2025-11-24T16:00:00.000Z",
    });
  });

  it("passes a validated page query for employee history", async () => {
    projections.findEvents.mockResolvedValueOnce({ events: [{ id: 7n }], nextCursor: null });
    const response = await request(app.getHttpServer())
      .get(`/employees/${EMPLOYEE}/events?limit=5&before=42`)
      .expect(200);
    expect(projections.findEvents).toHaveBeenCalledWith(
      { employee: EMPLOYEE },
      { limit: 5, before: 42n },
    );
    expect(response.body).toEqual({ events: [{ id: "7" }], nextCursor: null });
  });
});
