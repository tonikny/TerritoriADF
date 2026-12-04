import {
  ACCESS_EVENT_RESULTS,
  MONITORING_ISSUE_STATUSES,
  type AccessEventResult,
  type MonitoringAccessList,
  type MonitoringActiveUser,
  type MonitoringDailyPoint,
  type MonitoringIssueEvents,
  type MonitoringIssueList,
  type MonitoringIssueStatus,
  type MonitoringOverview,
  type MonitoringRouteSummary,
  type RequestStat,
  type UserActivityDay,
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

/** Dades d'usuaris i d'errors: cap memòria cau intermèdia. */
const NO_STORE = { "Cache-Control": "no-store" };

/** Sostre de files que es compten per als comptadors d'accessos del resum. */
const COUNT_LIMIT = 5_000;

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
function dailySeries(stats: RequestStat[], today: string, days: number): MonitoringDailyPoint[] {
  const series = new Map<string, MonitoringDailyPoint>();
  for (let index = 0; index < days; index += 1) {
    const day = subtractDays(today, days - 1 - index);
    series.set(day, { day, requests: 0, errors: 0, slow: 0 });
  }

  for (const row of stats) {
    const point = series.get(row.day);
    if (!point) {
      continue;
    }
    point.requests += row.count;
    point.errors += row.errors;
    point.slow += row.slow_count;
  }

  return [...series.values()];
}

/** Rànquing de rutes: les deu amb més peticions, amb mitjana i pitjor cas. */
function routeSummary(stats: RequestStat[]): MonitoringRouteSummary[] {
  const byRoute = new Map<
    string,
    {
      method: string;
      route: string;
      requests: number;
      errors: number;
      slow: number;
      totalMs: number;
      maxMs: number;
    }
  >();

  for (const row of stats) {
    const key = `${row.method} ${row.route}`;
    const entry = byRoute.get(key) ?? {
      method: row.method,
      route: row.route,
      requests: 0,
      errors: 0,
      slow: 0,
      totalMs: 0,
      maxMs: 0,
    };
    entry.requests += row.count;
    entry.errors += row.errors;
    entry.slow += row.slow_count;
    entry.totalMs += row.total_ms;
    entry.maxMs = Math.max(entry.maxMs, row.max_ms);
    byRoute.set(key, entry);
  }

  return [...byRoute.values()]
    .sort((a, b) => b.requests - a.requests || a.route.localeCompare(b.route))
    .slice(0, 10)
    .map((entry) => ({
      method: entry.method,
      route: entry.route,
      requests: entry.requests,
      errors: entry.errors,
      slow: entry.slow,
      max_ms: entry.maxMs,
      avg_ms: entry.requests > 0 ? Math.round(entry.totalMs / entry.requests) : 0,
    }));
}

/** Usuaris actius: suma els dies del període i resol el nom actual. */
function userSummary(activity: UserActivityDay[]): MonitoringActiveUser[] {
  const byUser = new Map<string, MonitoringActiveUser>();

  for (const row of activity) {
    const entry = byUser.get(row.user_id) ?? {
      user_id: row.user_id,
      username: UsersRepository.findById(row.user_id)?.username ?? null,
      requests: 0,
      last_at: null,
    };
    entry.requests += row.requests;
    if (row.last_at && (!entry.last_at || row.last_at > entry.last_at)) {
      entry.last_at = row.last_at;
    }
    byUser.set(row.user_id, entry);
  }

  return [...byUser.values()].sort((a, b) => b.requests - a.requests).slice(0, 10);
}

/**
 * Les cinc rutes del monitoratge intern (permís `view_monitoring`, admin).
 *
 * Són de lectura i totes van amb `Cache-Control: no-store`: hi passen noms
 * d'usuari, IPs i piles d'error. La comprovació del permís és al `preHandler`,
 * com a la resta del projecte.
 */
export function registerMonitoringRoutes(
  app: FastifyInstance,
  deps: ServiceDeps = defaultDeps,
): void {
  const typed = app.withTypeProvider<ZodTypeProvider>();
  const guard = [requireAuth, requirePermission("view_monitoring")];

  // GET /api/monitoring/overview — tot el que pinta el panell d'un sol cop.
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

      const stats = MonitoringRepository.listStats({ from, to: today, limit: 5_000 });
      const activity = MonitoringRepository.listActivity({ from, to: today, limit: 2_000 });

      let requests = 0;
      let errors = 0;
      let slow = 0;
      let unmatched = 0;
      for (const row of stats) {
        requests += row.count;
        errors += row.errors;
        slow += row.slow_count;
        if (row.route === "<unmatched>") {
          unmatched += row.count;
        }
      }

      const users = userSummary(activity);
      const fromIso = `${from}T00:00:00.000Z`;

      const body: MonitoringOverview = {
        days,
        from,
        to: today,
        counters: {
          requests,
          errors,
          slow,
          error_rate: requests > 0 ? Math.round((errors / requests) * 10_000) / 10 : 0,
          unmatched,
          open_issues: MonitoringRepository.listIssues({ status: "open", limit: 1_000 }).length,
          active_users: new Set(activity.map((row) => row.user_id)).size,
          failed_logins: MonitoringRepository.listAccess({
            from: fromIso,
            result: "fail",
            limit: COUNT_LIMIT,
          }).length,
          blocked_logins: MonitoringRepository.listAccess({
            from: fromIso,
            result: "blocked",
            limit: COUNT_LIMIT,
          }).length,
        },
        daily: dailySeries(stats, today, days),
        routes: routeSummary(stats),
        users,
        accesses: MonitoringRepository.listAccess({ limit: 20 }),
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
        open: MonitoringRepository.listIssues({ status: "open", limit: 1_000 }).length,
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

      const body: MonitoringAccessList = {
        events: MonitoringRepository.listAccess(options),
      };

      return reply.headers(NO_STORE).send(body);
    },
  );
}
