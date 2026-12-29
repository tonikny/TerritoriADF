import type {
  MonitoringActiveUser,
  MonitoringOverview,
  MonitoringRouteSummary,
} from "@territoriadf/contracts/monitoring";
import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";

import { MonitoringRepository } from "../../db/repositories/monitoringRepository.js";
import { UsersRepository } from "../../db/repositories/usersRepository.js";
import { defaultDeps, type ServiceDeps } from "../../services/deps.js";
import { flushLeafletCases } from "../../services/engineUsage.js";
import { dayOf, subtractDays } from "../../services/monitoring/dates.js";
import { monitorHealth } from "../../services/monitoringAlerts.js";
import { p95FromBuckets } from "../../services/requestWindow.js";
import { storageStats } from "../../services/storageStats.js";
import { dailySeries, monitoringGuard, NO_STORE } from "./shared.js";

const overviewQuery = z.object({
  days: z.enum(["7", "30"]).default("7").describe("Finestra del resum, en dies"),
});

/** GET /api/monitoring/overview — tot el que pinta el panell d'un sol cop. */
export function registerOverviewRoutes(
  app: FastifyInstance,
  deps: ServiceDeps = defaultDeps,
): void {
  const typed = app.withTypeProvider<ZodTypeProvider>();

  // Els accessos tenen la seva pròpia ruta: ací només hi ha els comptadors.
  typed.get(
    "/api/monitoring/overview",
    {
      preHandler: monitoringGuard,
      schema: {
        tags: ["monitoring"],
        summary: "Resum del període: comptadors, sèrie diària, rutes i usuaris",
        querystring: overviewQuery,
      },
    },
    async (request, reply) => {
      // Els casos de Leaflet es desen en un buffer i s'aboquen al tick de 60 s.
      // Com que aquest resum és l'únic lector, s'aboca abans de llegir: cap cas
      // no ha de quedar invisible fins al pròxim tick (i amb `NODE_ENV=test` el
      // tick no corre, així que aquesta és la via que fa provable el camí sencer
      // a l'E2E). Buidar un buffer buit no fa res.
      flushLeafletCases();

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

      const storage = storageStats();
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
        leaflet: MonitoringRepository.engineUsage(from, today),
        monitor: monitorHealth(),
        storage: {
          database_bytes: storage.databaseBytes,
          attachment_count: storage.attachmentCount,
          attachment_bytes: storage.attachmentBytes,
          total_bytes: storage.totalBytes,
        },
      };

      return reply.headers(NO_STORE).send(body);
    },
  );
}
