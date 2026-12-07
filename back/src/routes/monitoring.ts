import {
  ACCESS_EVENT_RESULTS,
  MONITORING_ISSUE_STATUSES,
  type AccessEventResult,
  type MonitoringActiveUser,
  type MonitoringDailyPoint,
  type MonitoringIssueEvents,
  type MonitoringIssueList,
  type MonitoringIssueStatus,
  type MonitoringOverview,
  type MonitoringRouteSummary,
} from "@territoriadf/contracts/monitoring";
import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";

import { MonitoringRepository } from "../db/repositories/monitoringRepository.js";
import { UsersRepository } from "../db/repositories/usersRepository.js";
import { NotFoundError } from "../errors.js";
import { requireAuth, requirePermission } from "../plugins/authorize.js";
import { dayOf, subtractDays } from "../plugins/metrics.js";
import { defaultDeps, type ServiceDeps } from "../services/deps.js";
import { monitorHealth } from "../services/monitoringAlerts.js";
import { p95FromBuckets } from "../services/requestWindow.js";

/** Dades d'usuaris i d'errors: cap memòria cau intermèdia. */
const NO_STORE = { "Cache-Control": "no-store" };

const dateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Format YYYY-MM-DD")
  .describe("Dia en hora local d'Europa/Madrid");

const overviewQuery = z.object({
  days: z.enum(["7", "30"]).default("7").describe("Finestra del resum, en dies"),
});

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

const accessQuery = z.object({
  from: dateSchema.optional(),
  to: dateSchema.optional(),
  result: z.enum(ACCESS_EVENT_RESULTS).optional(),
  username: z.string().min(1).max(64).optional(),
  limit: z.coerce.number().int().min(1).max(500).default(50),
});

/** Sèrie diària completa: els dies sense peticions hi surten a zero. */
function dailySeries(
  rows: { day: string; count: number; errors: number }[],
  today: string,
  days: number,
): MonitoringDailyPoint[] {
  const byDay = new Map(rows.map((row) => [row.day, row]));

  return Array.from({ length: days }, (_, index) => {
    const day = subtractDays(today, days - 1 - index);
    const row = byDay.get(day);
    return { day, requests: row?.count ?? 0, errors: row?.errors ?? 0 };
  });
}

/**
 * Les cinc rutes del monitoratge intern (permís `view_monitoring`, admin).
 *
 * Són de lectura i totes van amb `Cache-Control: no-store`: hi passen noms
 * d'usuari, IPs i piles d'error. La comprovació del permís és al `preHandler`,
 * com a la resta del projecte, i les sumes les fa SQLite (`GROUP BY`), de manera
 * que la ruta no es porta mai les files de tots els dies i totes les rutes.
 */
export function registerMonitoringRoutes(
  app: FastifyInstance,
  deps: ServiceDeps = defaultDeps,
): void {
  const typed = app.withTypeProvider<ZodTypeProvider>();
  const guard = [requireAuth, requirePermission("view_monitoring")];

  // GET /api/monitoring/overview — tot el que pinta el panell d'un sol cop.
  // Els accessos tenen la seva pròpia ruta: ací només hi ha els comptadors.
  typed.get(
    "/api/monitoring/overview",
    {
      preHandler: guard,
      schema: {
        tags: ["monitoring"],
        summary: "Resum del període: comptadors, sèrie diària, rutes i usuaris",
        querystring: overviewQuery,
      },
    },
    async (request, reply) => {
      const days = Number(request.query.days);
      const today = dayOf(deps.clock.nowIso());
      const from = subtractDays(today, days - 1);
      const periodStart = `${from}T00:00:00.000Z`;

      const byDay = MonitoringRepository.statsByDay(from, today);
      const byRoute = MonitoringRepository.statsByRoute(from, today);
      const reading = MonitoringRepository.readingStats(from, today);

      // Les sumes de totes les rutes donen els comptadors del període.
      let requests = 0;
      let errors = 0;
      let slow = 0;
      // La taxa d'errors es calcula amb les peticions d'API: les rutes que no
      // existeixen (`<unmatched>`) i el sostre del buffer (`<other>`) són bots i
      // soroll, i un escàner amb mil URL falses amagaria la taxa. Numerador i
      // denominador surten de les mateixes files; els totals es queden a
      // `requests`, `errors` i `unmatched`.
      let apiRequests = 0;
      let apiErrors = 0;
      for (const row of byRoute) {
        requests += row.count;
        errors += row.errors;
        slow += row.slow;
        if (row.route !== "<unmatched>" && row.route !== "<other>") {
          apiRequests += row.count;
          apiErrors += row.errors;
        }
      }

      const routes: MonitoringRouteSummary[] = byRoute.slice(0, 10).map((row) => ({
        method: row.method,
        route: row.route,
        requests: row.count,
        errors: row.errors,
        slow: row.slow,
        max_ms: row.max_ms,
        avg_ms: row.count > 0 ? Math.round(row.total_ms / row.count) : 0,
      }));

      const users: MonitoringActiveUser[] = MonitoringRepository.activityByUser(from, today).map(
        (row) => ({
          user_id: row.user_id,
          username: UsersRepository.findById(row.user_id)?.username ?? null,
          requests: row.requests,
          last_at: row.last_at,
        }),
      );

      const body: MonitoringOverview = {
        days,
        from,
        to: today,
        counters: {
          requests,
          api_requests: apiRequests,
          api_errors: apiErrors,
          errors,
          slow,
          // Errors per cada 1.000 peticions d'API, amb una decimal.
          error_rate:
            apiRequests > 0 ? Math.round(((apiErrors * 1_000) / apiRequests) * 10) / 10 : 0,
          p95_ms: p95FromBuckets(
            [reading.ms_le_50, reading.ms_le_100, reading.ms_le_300, reading.ms_le_1000],
            reading.count,
          ),
          unmatched: byRoute.find((row) => row.route === "<unmatched>")?.count ?? 0,
          open_issues: MonitoringRepository.countIssues("open"),
          active_users: MonitoringRepository.countActiveUsers(from, today),
          failed_logins: MonitoringRepository.countAccess({ from: periodStart, result: "fail" }),
          blocked_logins: MonitoringRepository.countAccess({
            from: periodStart,
            result: "blocked",
          }),
        },
        daily: dailySeries(byDay, today, days),
        routes,
        users,
        monitor: monitorHealth(),
      };

      return reply.headers(NO_STORE).send(body);
    },
  );

  // GET /api/monitoring/issues — errors agrupats, els més recents primer.
  typed.get(
    "/api/monitoring/issues",
    {
      preHandler: guard,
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
      preHandler: guard,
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
      preHandler: guard,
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

  // GET /api/monitoring/access — qui ha entrat, amb filtres.
  typed.get(
    "/api/monitoring/access",
    {
      preHandler: guard,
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
