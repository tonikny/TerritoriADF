import type { FastifyInstance } from "fastify";

import { registerOsmConflictRoutes } from "./osm/conflicts.js";
import { registerOsmJobRoutes } from "./osm/pushJobs.js";
import { registerOsmPushRoutes } from "./osm/push.js";
import { registerOsmStatusRoutes } from "./osm/status.js";

/**
 * Rutes de la sincronització amb OSM.
 *
 * Consultar l'estat demana `view_sync_status`; publicar, descartar, resoldre i
 * purgar demanen `sync_osm` (admin, ADR 0006 i 0013). Els guards són a
 * `routes/osm/shared.ts` i cada esquema viu al mòdul que el fa servir.
 *
 * El push retorna `202` amb un job (V4-03); `pushJobs.ts` en serveix el
 * progrés. El cos viu partit a `routes/osm/` (`status`, `push`, `pushJobs` i
 * `conflicts`).
 */
export function registerOsmRoutes(app: FastifyInstance): void {
  registerOsmStatusRoutes(app);
  registerOsmPushRoutes(app);
  registerOsmJobRoutes(app);
  registerOsmConflictRoutes(app);
}
