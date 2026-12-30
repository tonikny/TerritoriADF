import { z } from "./zod.js";

/** Tipus de punt d'interès (llista tancada: la icona i el color en depenen). */
export const PUNT_INTERES_TIPUS = [
  "acces",
  "aigua",
  "carrega",
  "trobada",
  "taller",
  "risc",
  "altre",
] as const;
export const puntInteresTipusSchema = z.enum(PUNT_INTERES_TIPUS);
export type PuntInteresTipus = (typeof PUNT_INTERES_TIPUS)[number];

/** Qui pot veure el punt: només la seva ADF o totes les ADFs amb sessió. */
export const PUNT_INTERES_VISIBILITATS = ["ADF_PRIVADA", "TOTES_ADFS"] as const;
export const puntInteresVisibilitatSchema = z.enum(PUNT_INTERES_VISIBILITATS);
export type PuntInteresVisibilitat = (typeof PUNT_INTERES_VISIBILITATS)[number];

export interface PuntInteres {
  id: string;
  adf_id: number;
  titol: string;
  descripcio: string | null;
  tipus: PuntInteresTipus;
  lat: number;
  lon: number;
  visibilitat: PuntInteresVisibilitat;
  creat_per: string | null;
  creat_at: string;
  actualitzat_at: string;
}

const latSchema = z.number().finite().min(-90).max(90);
const lonSchema = z.number().finite().min(-180).max(180);

export const puntInteresCreateSchema = z.object({
  adf_id: z.coerce.number().int().positive().optional(),
  titol: z.string().trim().min(1).max(200),
  descripcio: z.string().max(2000).nullable().optional(),
  tipus: puntInteresTipusSchema,
  lat: latSchema,
  lon: lonSchema,
  visibilitat: puntInteresVisibilitatSchema.optional(),
});
export type PuntInteresCreate = z.infer<typeof puntInteresCreateSchema>;

export const puntInteresUpdateSchema = z.object({
  adf_id: z.coerce.number().int().positive().optional(),
  titol: z.string().trim().min(1).max(200).optional(),
  descripcio: z.string().max(2000).nullable().optional(),
  tipus: puntInteresTipusSchema.optional(),
  lat: latSchema.optional(),
  lon: lonSchema.optional(),
  visibilitat: puntInteresVisibilitatSchema.optional(),
});
export type PuntInteresUpdate = z.infer<typeof puntInteresUpdateSchema>;

export const puntsInteresQuerySchema = z.object({
  adf: z.coerce.number().int().positive().optional(),
  tipus: puntInteresTipusSchema.optional(),
});

/** Punt d'interès com a Feature GeoJSON (per a la capa del mapa). */
export interface PuntInteresFeature {
  type: "Feature";
  id: string;
  geometry: {
    type: "Point";
    coordinates: [number, number];
  };
  properties: PuntInteres;
}
