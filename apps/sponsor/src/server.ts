import Fastify, { type FastifyInstance } from "fastify";
import type { SponsorEnv } from "./env.js";

export interface HealthReport {
  status: "ok";
  sponsorship: "enabled" | "disabled";
}

/**
 * The sponsor's HTTP surface. Phase 0 exposes health only; the sponsorship route (policy,
 * signature check, simulation, budget, then fee-payer signature) arrives in Phase 11.
 */
export function buildServer(env: SponsorEnv): FastifyInstance {
  const app = Fastify({
    logger: { redact: ["req.headers.authorization", "req.headers.cookie"] },
    bodyLimit: env.SPONSOR_MAX_TRANSACTION_SIZE * 2,
  });

  app.get("/health", async (): Promise<HealthReport> => ({
    status: "ok",
    sponsorship: env.SPONSOR_ENABLED ? "enabled" : "disabled",
  }));

  return app;
}
