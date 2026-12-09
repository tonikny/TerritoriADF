import { and, desc, gte, lte, sql } from "drizzle-orm";

import type { MonitoringLeafletCase } from "@territoriadf/contracts/monitoring";

import { db } from "../../index.js";
import { mapEngineDaily } from "../../schema.js";

/**
 * Casos de Leaflet (V4-20): sumes diàries anònimes per motiu.
 *
 * Només compta resolucions de Leaflet, no persones: no hi ha IP, ni usuari, ni
 * identificador de sessió. Les sumes arriben del buffer de
 * `services/engineUsage.ts`; la lectura agrupa per motiu perquè el panell pugui
 * dir quants navegadors hi acaben i per què.
 */
export const enginesRepository = {
  /** Suma les files del buffer. `onConflictDoUpdate` sobre `(day, reason)`. */
  upsertEngineUsage(rows: readonly (MonitoringLeafletCase & { day: string })[]): void {
    if (rows.length === 0) {
      return;
    }

    db.transaction((tx) => {
      for (const row of rows) {
        tx.insert(mapEngineDaily)
          .values(row)
          .onConflictDoUpdate({
            target: [mapEngineDaily.day, mapEngineDaily.reason],
            set: { count: sql`${mapEngineDaily.count} + excluded.count` },
          })
          .run();
      }
    });
  },

  /** Sumes del període per motiu, del més freqüent al menys. */
  engineUsage(from: string, to: string): MonitoringLeafletCase[] {
    return db
      .select({
        reason: mapEngineDaily.reason,
        count: sql<number>`sum(${mapEngineDaily.count})`,
      })
      .from(mapEngineDaily)
      .where(and(gte(mapEngineDaily.day, from), lte(mapEngineDaily.day, to)))
      .groupBy(mapEngineDaily.reason)
      .orderBy(desc(sql`sum(${mapEngineDaily.count})`))
      .all();
  },
};
