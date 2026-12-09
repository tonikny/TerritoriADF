import { LEAFLET_CASE_REASONS } from "@territoriadf/contracts/monitoring";
import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

import { mapEngineConstraints } from "./constraints.js";

/**
 * Casos de Leaflet per dia i motiu: quants navegadors hi acaben i per què
 * (V4-20), sense IP, usuari ni cap altra traça. Els èxits de MapLibre no s'hi
 * compten, així que la taula no té cap columna de motor.
 *
 * Viu fora de `schema.ts`, que té un sostre de `max-lines`, i el schema el torna
 * a exportar; `drizzle-kit` i els repositoris el veuen igual.
 */
export const mapEngineDaily = sqliteTable(
  "map_engine_daily",
  {
    day: text("day").notNull(), // YYYY-MM-DD en hora local d'Europa/Madrid
    reason: text("reason", { enum: [...LEAFLET_CASE_REASONS] }).notNull(),
    count: integer("count").notNull().default(0),
  },
  (t) => mapEngineConstraints(t),
);
