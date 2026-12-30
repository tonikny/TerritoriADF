import { and, asc, eq, or, type SQL } from "drizzle-orm";

import type {
  PuntInteres,
  PuntInteresTipus,
  PuntInteresUpdate,
} from "@territoriadf/contracts/puntsInteres";

import { db } from "../index.js";
import { puntsInteres } from "../schema.js";

type PuntInteresRow = typeof puntsInteres.$inferSelect;

function toPunt(row: PuntInteresRow): PuntInteres {
  return {
    id: row.id,
    adf_id: row.adf_id,
    titol: row.titol,
    descripcio: row.descripcio,
    tipus: row.tipus,
    lat: row.lat,
    lon: row.lon,
    visibilitat: row.visibilitat,
    creat_per: row.creat_per,
    creat_at: row.creat_at,
    actualitzat_at: row.actualitzat_at,
  };
}

export const PuntsInteresRepository = {
  /**
   * Punts de l'ADF demanada (privats i compartits) més els `TOTES_ADFS`
   * d'altres ADFs. Ordre estable per data de creació.
   */
  findByAdf(adfId: number, tipus?: PuntInteresTipus): PuntInteres[] {
    const conditions: SQL[] = [
      or(eq(puntsInteres.adf_id, adfId), eq(puntsInteres.visibilitat, "TOTES_ADFS"))!,
    ];
    if (tipus) {
      conditions.push(eq(puntsInteres.tipus, tipus));
    }
    return db
      .select()
      .from(puntsInteres)
      .where(and(...conditions))
      .orderBy(asc(puntsInteres.creat_at), asc(puntsInteres.id))
      .all()
      .map(toPunt);
  },

  findById(id: string): PuntInteres | undefined {
    const row = db.select().from(puntsInteres).where(eq(puntsInteres.id, id)).get();
    return row ? toPunt(row) : undefined;
  },

  insert(row: PuntInteres): void {
    db.insert(puntsInteres)
      .values({
        id: row.id,
        adf_id: row.adf_id,
        titol: row.titol,
        descripcio: row.descripcio,
        tipus: row.tipus,
        lat: row.lat,
        lon: row.lon,
        visibilitat: row.visibilitat,
        creat_per: row.creat_per,
        creat_at: row.creat_at,
        actualitzat_at: row.actualitzat_at,
      })
      .run();
  },

  update(
    id: string,
    changes: Partial<PuntInteresUpdate>,
    actualitzatAt: string,
  ): PuntInteres | undefined {
    db.update(puntsInteres)
      .set({ ...stripAdf(changes), actualitzat_at: actualitzatAt })
      .where(eq(puntsInteres.id, id))
      .run();
    return this.findById(id);
  },

  delete(id: string): number {
    return db.delete(puntsInteres).where(eq(puntsInteres.id, id)).run().changes;
  },
};

/** L'ADF creadora no es canvia mai amb un PATCH. */
function stripAdf(changes: Partial<PuntInteresUpdate>): Partial<PuntInteresUpdate> {
  const copy = { ...changes };
  delete copy.adf_id;
  return copy;
}
