import {
  MONITORING_ISSUE_STATUSES,
  type MonitoringIssueEvents,
  type MonitoringIssueList,
  type MonitoringIssueStatus,
} from "@territoriadf/contracts/monitoring";
import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";

import { MonitoringRepository } from "../../db/repositories/monitoringRepository.js";
import { NotFoundError } from "../../errors.js";
import { defaultDeps, type ServiceDeps } from "../../services/deps.js";
import { monitoringGuard, NO_STORE } from "./shared.js";

const issuesQuery = z.object({
  status: z.enum(MONITORING_ISSUE_STATUSES).optional().describe("Filtra per estat"),
  limit: z.coerce.number().int().min(1).max(200).default(50),
});

const issueParams = z.object({
  id: z.coerce.number().int().positive().describe("Identificador de l'error agrupat"),
});

const eventsQuery = z.object({
  limit: z.coerce.number().int().min(1).max(200).default(50),
});

const statusBody = z.object({
  status: z.enum(MONITORING_ISSUE_STATUSES).describe("Nou estat de l'error"),
});

/** Les rutes dels errors agrupats: llistar, veure ocurrències i canviar estat. */
export function registerIssueRoutes(app: FastifyInstance, deps: ServiceDeps = defaultDeps): void {
  const typed = app.withTypeProvider<ZodTypeProvider>();

  // GET /api/monitoring/issues — errors agrupats, els més recents primer.
  typed.get(
    "/api/monitoring/issues",
    {
      preHandler: monitoringGuard,
      schema: {
        tags: ["monitoring"],
        summary: "Errors agrupats per fingerprint",
        querystring: issuesQuery,
      },
    },
    async (request, reply) => {
      const options: { status?: MonitoringIssueStatus; limit: number } = {
        limit: request.query.limit,
      };
      if (request.query.status) {
        options.status = request.query.status;
      }

      const body: MonitoringIssueList = {
        issues: MonitoringRepository.listIssues(options),
        open: MonitoringRepository.countIssues("open"),
      };

      return reply.headers(NO_STORE).send(body);
    },
  );

  // GET /api/monitoring/issues/:id/events — ocurrències amb requestId i pila.
  typed.get(
    "/api/monitoring/issues/:id/events",
    {
      preHandler: monitoringGuard,
      schema: {
        tags: ["monitoring"],
        summary: "Últimes ocurrències d'un error agrupat",
        params: issueParams,
        querystring: eventsQuery,
      },
    },
    async (request, reply) => {
      const issue = MonitoringRepository.findIssueById(request.params.id);
      if (!issue) {
        throw new NotFoundError("Error agrupat no trobat");
      }

      const body: MonitoringIssueEvents = {
        issue,
        events: MonitoringRepository.listIssueEvents(issue.id, request.query.limit),
      };

      return reply.headers(NO_STORE).send(body);
    },
  );

  // PATCH /api/monitoring/issues/:id — marcar resolt o ignorat.
  typed.patch(
    "/api/monitoring/issues/:id",
    {
      preHandler: monitoringGuard,
      schema: {
        tags: ["monitoring"],
        summary: "Canvia l'estat d'un error agrupat",
        params: issueParams,
        body: statusBody,
      },
    },
    async (request, reply) => {
      const issue = MonitoringRepository.findIssueById(request.params.id);
      if (!issue) {
        throw new NotFoundError("Error agrupat no trobat");
      }

      const user = request.authUser!;
      const updated =
        MonitoringRepository.setIssueStatus(issue.id, request.body.status, {
          at: deps.clock.nowIso(),
          resolvedBy: user.id,
        }) ?? issue;

      request.log
        .child({ module: "monitoring", operation: "issue_status" })
        .info({ issue: issue.id, status: updated.status, by: user.id }, "Estat de l'error canviat");

      return reply.headers(NO_STORE).send(updated);
    },
  );
}
