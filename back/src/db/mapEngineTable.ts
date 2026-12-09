import { MAP_ENGINE_REASONS, MAP_ENGINES } from "@territoriadf/contracts/monitoring";
import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

import { mapEngineConstraints } from "./constraints.js";

/**
 * Resolucions de motor de mapa per dia, motor i motiu: quants navegadors acaben
 * a Leaflet i per què (V4-20), sense IP, usuari ni cap altra traça.
 *
 * Viu fora de `schema.ts`, que té un sostre de `max-lines`, i el schema el torna
 * a exportar; `drizzle-kit` i els repositoris el veuen igual.
 */
export const mapEngineDaily = sqliteTable(
  "map_engine_daily",
  {
    day: text("day").notNull(), // YYYY-MM-DD en hora local d'Europa/Madrid
    engine: text("engine", { enum: [...MAP_ENGINES] }).notNull(),
    reason: text("reason", { enum: [...MAP_ENGINE_REASONS] }).notNull(),
    count: integer("count").notNull().default(0),
  },
  (t) => mapEngineConstraints(t),
);
