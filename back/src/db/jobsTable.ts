import { sqliteTable, text, integer } from "drizzle-orm/sqlite-core";
import { sql } from "drizzle-orm";

import { SYNC_JOB_KINDS, SYNC_JOB_STATUSES } from "@territoriadf/contracts/sync";
import type { OsmPushResult, SyncJobProgress } from "@territoriadf/contracts/sync";

import { jobConstraints } from "./constraints.js";

/**
 * Jobs del backend (V4-03): feines llargues que no han de viure dins del cicle
 * d'una petició. Avui només el push d'OSM. La fila és la font de veritat del
 * progrés: el worker l'actualitza a cada hidrant i el client la consulta.
 *
 * `idempotency_key` és única (els NULL no hi compten): un reintent del client
 * amb la mateixa clau troba el job anterior en lloc de duplicar la feina.
 * `requested_by` i `adf_id` no tenen clau forana a posta: esborrar l'usuari o
 * l'ADF no ha de fer desaparèixer el rastre de qui va demanar el push.
 *
 * Viu fora de `schema.ts`, que té un sostre de `max-lines`; el schema el torna
 * a exportar i `drizzle-kit` el veu igual.
 */
export const jobs = sqliteTable(
  "jobs",
  {
    id: text("id").primaryKey(), // UUID
    kind: text("kind", { enum: [...SYNC_JOB_KINDS] }).notNull(),
    status: text("status", { enum: [...SYNC_JOB_STATUSES] })
      .notNull()
      .default("queued"),
    idempotency_key: text("idempotency_key"),
    requested_by: text("requested_by").notNull(),
    adf_id: integer("adf_id"),
    ids: text("ids", { mode: "json" }).$type<string[]>(),
    progress: text("progress", { mode: "json" }).$type<SyncJobProgress>(),
    result: text("result", { mode: "json" }).$type<OsmPushResult>(),
    error: text("error"),
    created_at: text("created_at")
      .notNull()
      .default(sql`CURRENT_TIMESTAMP`),
    started_at: text("started_at"),
    // Senyal de vida del worker que té el job (ISO). El worker la refresca cada
    // 30 s; la recuperació d'arrencada només reprèn els `running` sense senyal
    // recent, així un segon procés no es queda la feina d'un de viu.
    heartbeat_at: text("heartbeat_at"),
    finished_at: text("finished_at"),
  },
  (t) => jobConstraints(t),
);
