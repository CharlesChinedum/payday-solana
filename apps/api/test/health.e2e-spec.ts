import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import type { App } from "supertest/types.js";
import { HealthController } from "../src/health/health.controller.js";
import { PrismaService } from "../src/prisma/prisma.service.js";

describe("GET /health", () => {
  let app: INestApplication<App>;
  const prisma = { $queryRaw: vi.fn() };

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [HealthController],
      providers: [{ provide: PrismaService, useValue: prisma }],
    }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  it("returns 200 when the database answers", async () => {
    prisma.$queryRaw.mockResolvedValueOnce([{ "?column?": 1 }]);
    await request(app.getHttpServer()).get("/health").expect(200, { status: "ok", database: "up" });
  });

  it("returns 503 without error details when the database is down", async () => {
    prisma.$queryRaw.mockRejectedValueOnce(new Error("connect ECONNREFUSED 10.0.0.5:5432"));
    const response = await request(app.getHttpServer()).get("/health").expect(503);
    expect(response.body).toEqual({ status: "degraded", database: "down" });
    expect(JSON.stringify(response.body)).not.toContain("ECONNREFUSED");
  });
});
