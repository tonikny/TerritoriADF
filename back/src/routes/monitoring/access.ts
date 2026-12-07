import { ACCESS_EVENT_RESULTS, type AccessEventResult } from "@territoriadf/contracts/monitoring";
import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";

import { MonitoringRepository } from "../../db/repositories/monitoringRepository.js";
import { monitoringGuard, NO_STORE } from "./shared.js";

const dateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Format YYYY-MM-DD")
  .describe("Dia en hora local d'Europa/Madrid");

const accessQuery = z.object({
  from: dateSchema.optional(),
  to: dateSchema.optional(),
  result: z.enum(ACCESS_EVENT_RESULTS).optional(),
  username: z.string().min(1).max(64).optional(),
  limit: z.coerce.number().int().min(1).max(500).default(50),
});

/** GET /api/monitoring/access — qui ha entrat, amb filtres. */
export function registerAccessRoutes(app: FastifyInstance): void {
  const typed = app.withTypeProvider<ZodTypeProvider>();

  typed.get(
    "/api/monitoring/access",
    {
      preHandler: monitoringGuard,
      schema: {
        tags: ["monitoring"],
        summary: "Accessos registrats (login, logout, contrasenya i enllaç)",
        querystring: accessQuery,
      },
    },
    async (request, reply) => {
      const { from, to, result, username, limit } = request.query;

      const options: {
        from?: string;
        to?: string;
        result?: AccessEventResult;
        username?: string;
        limit: number;
      } = { limit };
      if (from) {
        options.from = `${from}T00:00:00.000Z`;
      }
      if (to) {
        options.to = `${to}T23:59:59.999Z`;
      }
      if (result) {
        options.result = result;
      }
      if (username) {
        options.username = username;
      }

      return reply.headers(NO_STORE).send(MonitoringRepository.listAccess(options));
    },
  );
}
