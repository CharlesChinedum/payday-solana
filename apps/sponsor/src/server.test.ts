import { afterEach, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { loadSponsorEnv } from "./env.js";
import { buildServer } from "./server.js";

const base = {
  SOLANA_RPC_URL: "https://api.devnet.solana.com",
  PAYDAY_PROGRAM_ID: "5pgGKjLiJMAmp4LEKfSoHagmEsrxWtC3FqWxmN4pCrAi",
};

describe("sponsor server", () => {
  let app: FastifyInstance | undefined;
  afterEach(async () => {
    await app?.close();
  });

  it("reports the kill-switch state on /health", async () => {
    app = buildServer(loadSponsorEnv(base));
    const response = await app.inject({ method: "GET", url: "/health" });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ status: "ok", sponsorship: "disabled" });
  });

  it("exposes no sponsorship route yet", async () => {
    app = buildServer(loadSponsorEnv(base));
    const response = await app.inject({ method: "POST", url: "/sponsor", payload: {} });
    expect(response.statusCode).toBe(404);
  });
});
