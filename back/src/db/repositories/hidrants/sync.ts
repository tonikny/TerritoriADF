import { eq, and, inArray, notInArray } from "drizzle-orm";

import type { HidrantOsmTags, HidrantSyncIssue } from "@territoriadf/contracts/hidrants";

import { db } from "../../index.js";
import { hidrants } from "../../schema.js";
import { nowISO, type ConflictDetails } from "./types.js";

/**
 * Estat de sincronització: el push i el pull d'OSM mouen `sync_status` i
 * `sync_error` per aquestes funcions, i ningú més no els escriu.
 */
export const hidrantSync = {
  /**
   * Marcar un hidrant com a sincronitzat amb èxit després d'una pujada a OSM.
   * Actualitza osm_id (si és creació), osm_version i synced_at.
   * ESBORRA sync_error si n'hi havia.
   */
  markSynced(id: string, osmVersion: number, osmId?: number): void {
    const now = nowISO();
    const updates: Record<string, unknown> = {
      sync_status: "SYNCED",
      osm_version: osmVersion,
      synced_at: now,
      sync_error: null,
      updated_at: now,
    };
    if (osmId !== undefined) {
      updates.osm_id = osmId;
    }
    db.update(hidrants).set(updates).where(eq(hidrants.id, id)).run();
  },

  /**
   * Marcar un hidrant com a CONFLICT després d'un 409 d'OSM.
   * Emmagatzema els detalls del conflicte a sync_error (JSON):
   * { localVersion, osmVersion, osmLat, osmLon, osmTags, diffFields }
   * NO canvia osm_version perquè la necessitem pel .osc.
   */
  markConflict(id: string, errorDetails: ConflictDetails): void {
    db.update(hidrants)
      .set({
        sync_status: "CONFLICT",
        sync_error: { kind: "conflict", ...errorDetails },
        updated_at: nowISO(),
      })
      .where(eq(hidrants.id, id))
      .run();
  },

  /**
   * Marcar un hidrant com a ERROR després d'un error inesperat.
   */
  markError(id: string, errorMessage: string): void {
    db.update(hidrants)
      .set({
        sync_status: "ERROR",
        sync_error: { kind: "error", message: errorMessage },
        updated_at: nowISO(),
      })
      .where(eq(hidrants.id, id))
      .run();
  },

  /** Un hidrant amb avisos: es pot pujar, però el panell els ha de veure. */
  markReview(id: string, issues: HidrantSyncIssue[]) {
    db.update(hidrants)
      .set({
        sync_status: "REVIEW",
        sync_error: { kind: "review", issues },
        updated_at: nowISO(),
      })
      .where(eq(hidrants.id, id))
      .run();
  },

  /**
   * Guardar les dades remotes d'OSM per al diff.
   * No toca les dades locals (lat, lon, osm_tags).
   */
  saveRemoteData(id: string, lat: number, lon: number, osmTags: Record<string, string>): void {
    db.update(hidrants)
      .set({
        remote_lat: lat,
        remote_lon: lon,
        remote_osm_tags: osmTags,
      })
      .where(eq(hidrants.id, id))
      .run();
  },

  /** Netejar les dades remotes guardades. */
  clearRemoteData(id: string): void {
    db.update(hidrants)
      .set({
        remote_lat: null,
        remote_lon: null,
        remote_osm_tags: null,
      })
      .where(eq(hidrants.id, id))
      .run();
  },

  /** Resoldre un conflicte: actualitzar amb les dades d'OSM (merge manual o automàtic). */
  resolveConflict(
    id: string,
    data: { osmVersion: number; lat: number; lon: number; osmTags: HidrantOsmTags },
  ): void {
    const now = nowISO();
    db.update(hidrants)
      .set({
        sync_status: "SYNCED",
        osm_version: data.osmVersion,
        lat: data.lat,
        lon: data.lon,
        osm_tags: data.osmTags,
        sync_error: null,
        synced_at: now,
        updated_at: now,
      })
      .where(eq(hidrants.id, id))
      .run();
  },

  /**
   * Descartar els canvis locals: recupera les etiquetes remotes d'OSM del
   * darrer pull i el marca com a sincronitzat.
   */
  restoreRemoteTags(id: string, osmTags: HidrantOsmTags, syncedAt: string): void {
    db.update(hidrants)
      .set({
        osm_tags: osmTags,
        sync_status: "SYNCED",
        synced_at: syncedAt,
        updated_at: syncedAt,
      })
      .where(eq(hidrants.id, id))
      .run();
  },

  /** Inserció/actualització massiva del pull d'OSM (per `osm_id`). */
  upsertFromOsm(data: {
    id: string;
    osm_id: number;
    osm_version: number;
    adf_id: number;
    lat: number;
    lon: number;
    osm_tags: HidrantOsmTags;
    synced_at: string;
  }): void {
    db.insert(hidrants)
      .values({
        ...data,
        sync_status: "SYNCED",
        updated_at: data.synced_at,
      })
      .onConflictDoUpdate({
        target: hidrants.id,
        set: {
          osm_id: data.osm_id,
          lat: data.lat,
          lon: data.lon,
          osm_version: data.osm_version,
          osm_tags: data.osm_tags,
          sync_status: "SYNCED",
          synced_at: data.synced_at,
          updated_at: data.synced_at,
        },
      })
      .run();
  },

  /**
   * Marca com a MISSING_IN_OSM els hidrants SYNCED de l'ADF que ja no surten
   * al pull. Retorna el nombre de files marcades.
   */
  markMissingInOsm(adfId: number, currentOsmIds: number[], timestamp: string): number {
    const missingCondition =
      currentOsmIds.length > 0
        ? and(
            eq(hidrants.adf_id, adfId),
            eq(hidrants.sync_status, "SYNCED"),
            notInArray(hidrants.osm_id, currentOsmIds),
          )
        : and(eq(hidrants.adf_id, adfId), eq(hidrants.sync_status, "SYNCED"));

    return db
      .update(hidrants)
      .set({ sync_status: "MISSING_IN_OSM", updated_at: timestamp })
      .where(missingCondition)
      .run().changes;
  },

  /**
   * Esborrar definitivament els hidrants marcats com a MISSING_IN_OSM (el pull no
   * els ha trobat a OSM). Cal indicar ids concrets o una ADF: mai tota la base.
   * Retorna el nombre de files esborrades.
   */
  purgeMissingInOsm(opts: { adfId?: number | undefined; ids?: string[] | undefined }): number {
    const conditions = [eq(hidrants.sync_status, "MISSING_IN_OSM")];
    if (opts.ids && opts.ids.length > 0) {
      conditions.push(inArray(hidrants.id, opts.ids));
    } else if (opts.adfId) {
      conditions.push(eq(hidrants.adf_id, opts.adfId));
    } else {
      return 0;
    }
    return db
      .delete(hidrants)
      .where(and(...conditions))
      .run().changes;
  },
};
