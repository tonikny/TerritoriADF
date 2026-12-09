import { and, desc, eq, gte, lte, sql } from "drizzle-orm";

import type {
  MapEngineId,
  MapEngineReason,
  MonitoringEngineUsage,
} from "@territoriadf/contracts/monitoring";

import { db } from "../../index.js";
import { mapEngineDaily } from "../../schema.js";

/**
 * Ús dels motors de mapa (V4-20): sumes diàries anònimes.
 *
 * Només compta resolucions, no persones: no hi ha IP, ni usuari, ni identificador
 * de sessió. Les sumes arriben del buffer de `services/engineUsage.ts`, que
 * aboca un cop per minut; la lectura agrupa per motor i motiu perquè el panell
 * pugui dir quants navegadors acaben a Leaflet i per què.
 */
export const enginesRepository = {
  /** Suma les files del buffer. `onConflictDoUpdate` sobre `(day, engine, reason)`. */
  upsertEngineUsage(rows: readonly (MonitoringEngineUsage & { day: string })[]): void {
    if (rows.length === 0) {
      return;
    }

    db.transaction((tx) => {
      for (const row of rows) {
        tx.insert(mapEngineDaily)
          .values(row)
          .onConflictDoUpdate({
            target: [mapEngineDaily.day, mapEngineDaily.engine, mapEngineDaily.reason],
            set: { count: sql`${mapEngineDaily.count} + excluded.count` },
          })
          .run();
      }
    });
  },

  /** Sumes del període per motor i motiu, de la combinació més freqüent a la menys. */
  engineUsage(
    from: string,
    to: string,
  ): { engine: MapEngineId; reason: MapEngineReason; count: number }[] {
    return db
      .select({
        engine: mapEngineDaily.engine,
        reason: mapEngineDaily.reason,
        count: sql<number>`sum(${mapEngineDaily.count})`,
      })
      .from(mapEngineDaily)
      .where(and(gte(mapEngineDaily.day, from), lte(mapEngineDaily.day, to)))
      .groupBy(mapEngineDaily.engine, mapEngineDaily.reason)
      .orderBy(desc(sql`sum(${mapEngineDaily.count})`))
      .all();
  },

  /** Files d'un dia concret: només per als tests i per comprovar la clau. */
  listEngineUsage(day: string): { engine: MapEngineId; reason: MapEngineReason; count: number }[] {
    return db
      .select({
        engine: mapEngineDaily.engine,
        reason: mapEngineDaily.reason,
        count: mapEngineDaily.count,
      })
      .from(mapEngineDaily)
      .where(eq(mapEngineDaily.day, day))
      .all();
  },
};
