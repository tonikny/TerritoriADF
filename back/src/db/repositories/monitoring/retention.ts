import { and, eq, isNotNull, lt } from "drizzle-orm";

import { truncateIp } from "../../../utils/privacy.js";
import { db } from "../../index.js";
import {
  accessEvents,
  mapEngineDaily,
  monitoringEvents,
  monitoringMeta,
  requestStats,
  userActivityDaily,
} from "../../schema.js";

/** Dates de tall de la retenció (`<`): vegeu `docs/ARCHITECTURE.md` §2.4. */
export interface RetentionOptions {
  /** ISO de l'instant de la passada; es desa a `monitoring_meta`. */
  now: string;
  eventsBefore: string;
  accessBefore: string;
  statsBefore: string;
  activityBefore: string;
  /** Els accessos més vells que això perden la IP sencera i l'agent (ADR 0019). */
  minimizeBefore: string;
}

/** El que caduca i el que s'ha de deslligar d'una persona. */
export const retentionRepository = {
  /**
   * Esborra el que ha caducat. La data de l'última passada es desa a
   * `monitoring_meta` dins de la mateixa transacció, així que la retenció i el
   * seu rastre mai no divergeixen. Els errors agrupats no s'esborren mai.
   */
  applyRetention(options: RetentionOptions): {
    events: number;
    access: number;
    minimized: number;
    stats: number;
    leaflet: number;
    activity: number;
  } {
    return db.transaction((tx) => {
      const events = tx
        .delete(monitoringEvents)
        .where(lt(monitoringEvents.at, options.eventsBefore))
        .run().changes;
      const access = tx
        .delete(accessEvents)
        .where(lt(accessEvents.at, options.accessBefore))
        .run().changes;
      const stats = tx
        .delete(requestStats)
        .where(lt(requestStats.day, options.statsBefore))
        .run().changes;
      // Els casos de Leaflet es queden els mateixos 400 dies que els resums de
      // peticions: és una dada de producte, no una traça de persona.
      const leaflet = tx
        .delete(mapEngineDaily)
        .where(lt(mapEngineDaily.day, options.statsBefore))
        .run().changes;
      const activity = tx
        .delete(userActivityDaily)
        .where(lt(userActivityDaily.day, options.activityBefore))
        .run().changes;

      // Minimització (ADR 0019): la IP sencera només viu 30 dies i l'agent encara
      // menys. Es fa després d'esborrar perquè les files caducades no es toquen
      // dues vegades. La taula no té clau: s'agrupa per IP (totes les files de la
      // mateixa adreça reben el mateix prefix) i la segona passada no hi torna.
      const oldIps = tx
        .selectDistinct({ ip: accessEvents.ip })
        .from(accessEvents)
        .where(and(isNotNull(accessEvents.ip), lt(accessEvents.at, options.minimizeBefore)))
        .all();
      let minimized = 0;
      for (const row of oldIps) {
        if (!row.ip) {
          continue;
        }
        const truncated = truncateIp(row.ip);
        if (truncated === row.ip) {
          continue;
        }
        minimized += tx
          .update(accessEvents)
          .set({ ip: truncated, user_agent: null })
          .where(and(eq(accessEvents.ip, row.ip), lt(accessEvents.at, options.minimizeBefore)))
          .run().changes;
      }
      // Files velles que encara porten agent i no tenen IP (o ja la tenien
      // truncada d'una passada anterior).
      minimized += tx
        .update(accessEvents)
        .set({ user_agent: null })
        .where(and(isNotNull(accessEvents.user_agent), lt(accessEvents.at, options.minimizeBefore)))
        .run().changes;

      tx.insert(monitoringMeta)
        .values({ key: "last_retention_at", value: options.now })
        .onConflictDoUpdate({
          target: monitoringMeta.key,
          set: { value: options.now },
        })
        .run();

      return { events, access, minimized, stats, leaflet, activity };
    });
  },

  /**
   * Suprimir un usuari esborrat (ADR 0019): les seves traces d'accés i la seva
   * activitat marxen, i els errors es queden sense amo perquè són evidència del
   * sistema i no de la persona. Les files d'accés sense `user_id` (intents
   * fallits amb el seu nom) no s'hi toquen: no són seves.
   */
  purgeUser(userId: string): { access: number; activity: number; events: number } {
    return db.transaction((tx) => {
      const access = tx.delete(accessEvents).where(eq(accessEvents.user_id, userId)).run().changes;
      const activity = tx
        .delete(userActivityDaily)
        .where(eq(userActivityDaily.user_id, userId))
        .run().changes;
      const events = tx
        .update(monitoringEvents)
        .set({ user_id: null })
        .where(eq(monitoringEvents.user_id, userId))
        .run().changes;

      return { access, activity, events };
    });
  },
};
