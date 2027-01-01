import { index, check } from "drizzle-orm/sqlite-core";
import { sql } from "drizzle-orm";
import type { SQLiteColumn } from "drizzle-orm/sqlite-core";
import {
  PUNT_INTERES_ICONES,
  PUNT_INTERES_VISIBILITATS,
} from "@territoriadf/contracts/puntsInteres";

/**
 * Regles físiques de `punts_interes`. Viuen fora de `constraints.ts` perquè
 * aquell fitxer té un sostre de `max-lines`; el patró és el mateix.
 */
type Cols<TKeys extends string> = Record<TKeys, SQLiteColumn>;

const inList = (values: readonly string[]) =>
  sql.raw(values.map((value) => `'${value.replace(/'/g, "''")}'`).join(", "));

export function puntInteresConstraints(
  t: Cols<"adf_id" | "titol" | "icona" | "visibilitat" | "lat" | "lon">,
) {
  return {
    adfIdx: index("idx_punts_interes_adf").on(t.adf_id),
    visibilitatIdx: index("idx_punts_interes_visibilitat").on(t.visibilitat),
    titolCheck: check("punts_interes_titol_check", sql`length(trim(${t.titol})) > 0`),
    iconaCheck: check(
      "punts_interes_icona_check",
      sql`${t.icona} IN (${inList(PUNT_INTERES_ICONES)})`,
    ),
    visibilitatCheck: check(
      "punts_interes_visibilitat_check",
      sql`${t.visibilitat} IN (${inList(PUNT_INTERES_VISIBILITATS)})`,
    ),
    latCheck: check("punts_interes_lat_check", sql`${t.lat} BETWEEN -90 AND 90`),
    lonCheck: check("punts_interes_lon_check", sql`${t.lon} BETWEEN -180 AND 180`),
  };
}
