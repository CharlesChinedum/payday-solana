import { solanaAddressSchema } from "@payday/validation";
import { z } from "zod";

export const addressParamSchema = solanaAddressSchema;

/** Keyset pagination over chain_events: `before` is the `id` of the last event already seen. */
export const eventsQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(20),
  before: z
    .string()
    .regex(/^[1-9]\d{0,17}$/, "must be an event id")
    .transform((value) => BigInt(value))
    .optional(),
});

export type EventsQuery = z.infer<typeof eventsQuerySchema>;
