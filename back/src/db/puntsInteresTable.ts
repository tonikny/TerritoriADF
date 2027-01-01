import { sqliteTable, text, integer, real } from "drizzle-orm/sqlite-core";
import { sql } from "drizzle-orm";

import {
  PUNT_INTERES_ICONES,
  PUNT_INTERES_VISIBILITATS,
} from "@territoriadf/contracts/puntsInteres";

import { puntInteresConstraints } from "./puntsInteresConstraints.js";
import { adfs, users } from "./schema.js";

/**
 * Punts d'interès de les ADFs: anotacions de servei al mapa (accés a aigua,
 * zona de càrrega, punt de trobada…). No són hidrants ni incidències i no van
 * a OSM.
 *
 * Viu fora de `schema.ts`, que té un sostre de `max-lines`; el schema el torna
 * a exportar i `drizzle-kit` el veu igual.
 */
export const puntsInteres = sqliteTable(
  "punts_interes",
  {
    id: text("id").primaryKey(), // UUID
    // Si l'ADF desapareix, els seus punts també.
    adf_id: integer("adf_id")
      .notNull()
      .references(() => adfs.id, { onDelete: "cascade" }),
    titol: text("titol").notNull(),
    descripcio: text("descripcio"),
    icona: text("icona", { enum: [...PUNT_INTERES_ICONES] }).notNull(),
    lat: real("lat").notNull(),
    lon: real("lon").notNull(),
    visibilitat: text("visibilitat", { enum: [...PUNT_INTERES_VISIBILITATS] })
      .notNull()
      .default("ADF_PRIVADA"),
    // L'autor és historial: si l'usuari s'esborra, el punt queda.
    creat_per: text("creat_per").references(() => users.id, { onDelete: "set null" }),
    creat_at: text("creat_at")
      .notNull()
      .default(sql`CURRENT_TIMESTAMP`),
    actualitzat_at: text("actualitzat_at")
      .notNull()
      .default(sql`CURRENT_TIMESTAMP`),
  },
  (t) => puntInteresConstraints(t),
);
