import { count, eq, and, ne, inArray, lt, notInArray } from "drizzle-orm";

import type { SyncStatus } from "@territoriadf/contracts/sync";

import { db } from "../../index.js";
import { hidrants } from "../../schema.js";
import type { HidrantData, PendingHidrantData } from "./types.js";

/** Lectures de la taula `hidrants`: recomptes, cerques i el llistat de pendents. */
export const hidrantQueries = {
  countByAdf(adfId: number): number {
    const res = db
      .select({ count: count() })
      .from(hidrants)
      .where(eq(hidrants.adf_id, adfId))
      .get();
    return res?.count || 0;
  },

  /**
   * Hidrants en un estat de sincronització que no s'han tocat des de `before`.
   * És el senyal de «fa un dia que és en error i no baixa».
   */
  countSyncStatusOlderThan(status: SyncStatus, before: string): number {
    const row = db
      .select({ total: count() })
      .from(hidrants)
      .where(and(eq(hidrants.sync_status, status), lt(hidrants.updated_at, before)))
      .get();
    return row?.total ?? 0;
  },

  /** Recompte per `sync_status`: el backlog que es paga i el que espera push. */
  syncStatusCounts(): { status: SyncStatus; total: number }[] {
    return db
      .select({ status: hidrants.sync_status, total: count() })
      .from(hidrants)
      .groupBy(hidrants.sync_status)
      .all() as { status: SyncStatus; total: number }[];
  },

  findActiveByAdf(adfId: number): HidrantData[] {
    return db
      .select()
      .from(hidrants)
      .where(
        and(
          eq(hidrants.adf_id, adfId),
          // El que s'esborrarà aviat i el que ja no és a OSM no es pinten al mapa.
          notInArray(hidrants.sync_status, ["PENDING_DELETE", "MISSING_IN_OSM"]),
        ),
      )
      .all() as HidrantData[];
  },

  findByIdAndAdf(id: string, adfId: number): HidrantData | undefined {
    return db
      .select()
      .from(hidrants)
      .where(and(eq(hidrants.id, id), eq(hidrants.adf_id, adfId)))
      .get() as HidrantData | undefined;
  },

  findByOsmId(osmId: number): HidrantData | undefined {
    return db.select().from(hidrants).where(eq(hidrants.osm_id, osmId)).get() as
      HidrantData | undefined;
  },

  /**
   * Obtenir tots els hidrants amb un sync_status determinat.
   * Utilitzat per al push sync: trobar PENDING_CREATE, PENDING_UPDATE, PENDING_DELETE.
   */
  findBySyncStatus(statuses: SyncStatus[]): HidrantData[] {
    return db
      .select()
      .from(hidrants)
      .where(inArray(hidrants.sync_status, statuses))
      .all() as HidrantData[];
  },

  /**
   * Obtenir tots els hidrants en estat CONFLICT (o els d'una ADF).
   */
  findConflicts(adfId?: number): HidrantData[] {
    return db
      .select()
      .from(hidrants)
      .where(
        adfId === undefined
          ? eq(hidrants.sync_status, "CONFLICT")
          : and(eq(hidrants.sync_status, "CONFLICT"), eq(hidrants.adf_id, adfId)),
      )
      .all() as HidrantData[];
  },

  findByReview(adfId?: number) {
    const conditions = [eq(hidrants.sync_status, "REVIEW")];
    if (adfId) {
      conditions.push(eq(hidrants.adf_id, adfId));
    }
    return db
      .select()
      .from(hidrants)
      .where(and(...conditions))
      .all();
  },

  /**
   * Obtenir tots els hidrants no-SYNCED d'una ADF amb detalls per a la UI.
   * Retorna tags parsejats i camps extrets (street, num).
   */
  findByAdfWithDetails(adfId: number): PendingHidrantData[] {
    const rows = db
      .select()
      .from(hidrants)
      .where(and(eq(hidrants.adf_id, adfId), ne(hidrants.sync_status, "SYNCED")))
      .all() as HidrantData[];

    return rows.map((h) => {
      const tags = h.osm_tags ?? {};
      return {
        ...h,
        // El WHERE d'aquesta consulta garanteix que no hi ha cap fila SYNCED.
        sync_status: h.sync_status as Exclude<SyncStatus, "SYNCED">,
        street: tags["addr:street"] || "",
        num: tags["addr:housenumber"] || "",
      };
    });
  },

  /**
   * Obtenir hidrants per IDs.
   */
  findByIds(ids: string[]): HidrantData[] {
    if (ids.length === 0) {
      return [];
    }
    return db.select().from(hidrants).where(inArray(hidrants.id, ids)).all() as HidrantData[];
  },

  /** Sense `adfId` compta tota la base; amb `adfId`, només aquella ADF. */
  getSyncStats(adfId?: number) {
    const results = db
      .select({
        status: hidrants.sync_status,
        count: count(),
      })
      .from(hidrants)
      .where(adfId === undefined ? undefined : eq(hidrants.adf_id, adfId))
      .groupBy(hidrants.sync_status)
      .all();

    const stats = {
      SYNCED: 0,
      MISSING_IN_OSM: 0,
      PENDING_CREATE: 0,
      PENDING_UPDATE: 0,
      PENDING_DELETE: 0,
      CONFLICT: 0,
      ERROR: 0,
      REVIEW: 0,
      total_pending: 0,
    };

    for (const res of results) {
      const status = res.status as keyof typeof stats;
      if (status in stats) {
        stats[status] = res.count;
        if (
          status !== "SYNCED" &&
          status !== "CONFLICT" &&
          status !== "ERROR" &&
          status !== "MISSING_IN_OSM"
        ) {
          stats.total_pending += res.count;
        }
      }
    }

    return stats;
  },
};
