import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { agendaQuerySchema, type AgendaSummary } from "@territoriadf/contracts/agenda";

import { AdfsRepository } from "../db/repositories/adfsRepository.js";
import { AgendaRepository } from "../db/repositories/agendaRepository.js";
import { AgendaTasksRepository } from "../db/repositories/agendaTasksRepository.js";
import { BadRequestError } from "../errors.js";
import {
  ADF_FROM_QUERY,
  requireAuth,
  requireFederationAdfScope,
  requirePermission,
} from "../plugins/authorize.js";
import { assertRange } from "../services/agendaPolicy.js";

export function registerAgendaSummaryRoutes(app: FastifyInstance): void {
  const typed = app.withTypeProvider<ZodTypeProvider>();

  typed.get(
    "/api/agenda/resum",
    {
      preHandler: [
        requireAuth,
        requirePermission("view_agenda"),
        requireFederationAdfScope(ADF_FROM_QUERY, { required: true }),
      ],
      schema: {
        tags: ["agenda"],
        summary: "Comptadors de la pestanya Activitat",
        querystring: agendaQuerySchema,
      },
    },
    async (request, reply) => {
      const adfId = request.query.adf;
      if (!adfId) {
        throw new BadRequestError("No s'ha pogut identificar l'ADF", "ADF_NOT_IDENTIFIED");
      }
      assertRange(request.query.des_de, request.query.fins_a);
      const user = request.authUser!;
      const includePrivate = user.role === "admin" || user.adf_id === adfId;
      const summary: AgendaSummary = {
        upcoming_events: AgendaRepository.countInRange({
          adfId,
          federationId: AdfsRepository.findFederationId(adfId),
          from: request.query.des_de,
          to: request.query.fins_a,
          includePrivate,
        }),
        pending_tasks: includePrivate ? AgendaTasksRepository.countPending(adfId) : 0,
      };
      return reply.send(summary);
    },
  );
}
