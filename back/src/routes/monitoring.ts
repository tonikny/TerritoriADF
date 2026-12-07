import type { FastifyInstance } from "fastify";

import { defaultDeps, type ServiceDeps } from "../services/deps.js";
import { registerAccessRoutes } from "./monitoring/access.js";
import { registerIssueRoutes } from "./monitoring/issues.js";
import { registerOverviewRoutes } from "./monitoring/overview.js";

/**
 * Les cinc rutes del monitoratge intern (permís `view_monitoring`, admin).
 *
 * Són de lectura (menys el `PATCH` de l'estat) i totes van amb
 * `Cache-Control: no-store`: hi passen noms d'usuari, IPs i piles d'error. La
 * comprovació del permís és al `preHandler`, com a la resta del projecte, i les
 * sumes les fa SQLite (`GROUP BY`), de manera que la ruta no es porta mai les
 * files de tots els dies i totes les rutes.
 *
 * El cos viu partit a `routes/monitoring/` (`overview`, `issues` i `access`).
 */
export function registerMonitoringRoutes(
  app: FastifyInstance,
  deps: ServiceDeps = defaultDeps,
): void {
  registerOverviewRoutes(app, deps);
  registerIssueRoutes(app, deps);
  registerAccessRoutes(app);
}
