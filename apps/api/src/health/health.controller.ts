import { Controller, Get, HttpCode, HttpStatus, Res } from "@nestjs/common";
import type { Response } from "express";
import { PrismaService } from "../prisma/prisma.service.js";

export interface HealthReport {
  status: "ok" | "degraded";
  database: "up" | "down";
}

@Controller("health")
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  /** 200 when every dependency answers, 503 otherwise; never leaks error details. */
  @Get()
  @HttpCode(HttpStatus.OK)
  async check(@Res({ passthrough: true }) res: Response): Promise<HealthReport> {
    const database = await this.prisma.$queryRaw`SELECT 1`.then(
      () => "up" as const,
      () => "down" as const,
    );
    if (database === "down") res.status(HttpStatus.SERVICE_UNAVAILABLE);
    return { status: database === "up" ? "ok" : "degraded", database };
  }
}
