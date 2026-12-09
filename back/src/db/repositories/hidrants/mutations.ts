import { eq, and, inArray } from "drizzle-orm";

import { db } from "../../index.js";
import { hidrants } from "../../schema.js";
import { nowISO, type HidrantData, type HidrantPatch } from "./types.js";

/** Escriptures bàsiques d'un hidrant: alta, edició, esborrat i descart en bloc. */
export const hidrantMutations = {
  create(data: Omit<HidrantData, "created_at" | "updated_at">): void {
    db.insert(hidrants)
      .values({
        id: data.id,
        osm_id: data.osm_id,
        osm_version: data.osm_version,
        adf_id: data.adf_id,
        lat: data.lat,
        lon: data.lon,
        osm_tags: data.osm_tags ?? {},
        service_tags: data.service_tags ?? {},
        sync_status: data.sync_status,
      })
      .run();
  },

  /** Camp absent i camp `undefined` volen dir el mateix: no tocar-lo. */
  update(id: string, adfId: number, data: HidrantPatch): void {
    db.update(hidrants)
      .set({
        lat: data.lat,
        lon: data.lon,
        osm_tags: data.osm_tags,
        service_tags: data.service_tags,
        sync_status: data.sync_status,
        updated_at: nowISO(),
      })
      .where(and(eq(hidrants.id, id), eq(hidrants.adf_id, adfId)))
      .run();
  },

  /** Marca per esborrar a OSM: la fila viu fins que el push confirma l'esborrat. */
  delete(id: string): void {
    db.delete(hidrants).where(eq(hidrants.id, id)).run();
  },

  markForDeletion(id: string): void {
    db.update(hidrants)
      .set({
        sync_status: "PENDING_DELETE",
        updated_at: nowISO(),
      })
      .where(eq(hidrants.id, id))
      .run();
  },

  /**
   * Marcar múltiples hidrants com a SYNCED (descartar canvis).
   */
  markManySynced(ids: string[]) {
    if (ids.length === 0) {
      return;
    }
    const now = nowISO();
    db.update(hidrants)
      .set({
        sync_status: "SYNCED",
        sync_error: null,
        synced_at: now,
        updated_at: now,
      })
      .where(inArray(hidrants.id, ids))
      .run();
  },

  /**
   * Esborrar múltiples hidrants per IDs.
   */
  deleteMany(ids: string[]) {
    if (ids.length === 0) {
      return;
    }
    db.delete(hidrants).where(inArray(hidrants.id, ids)).run();
  },
};
