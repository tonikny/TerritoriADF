import { z } from "./zod.js";

/**
 * Icones permeses per a un punt d'interès. L'usuari en tria una de la llista;
 * el valor desat és l'emoji, així que la BD i la UI fan servir el mateix.
 */
export const PUNT_INTERES_ICONES = [
  "💧",
  "🤝",
  "📦",
  "🛠️",
  "🛤️",
  "⚠️",
  "🚧",
  "🏠",
  "📡",
  "🚒",
  "🅿️",
  "📌",
] as const;
export const puntInteresIconaSchema = z.enum(PUNT_INTERES_ICONES);
export type PuntInteresIcona = (typeof PUNT_INTERES_ICONES)[number];

/** Qui pot veure el punt: només la seva ADF o totes les ADFs amb sessió. */
export const PUNT_INTERES_VISIBILITATS = ["ADF_PRIVADA", "TOTES_ADFS"] as const;
export const puntInteresVisibilitatSchema = z.enum(PUNT_INTERES_VISIBILITATS);
export type PuntInteresVisibilitat = (typeof PUNT_INTERES_VISIBILITATS)[number];

export interface PuntInteres {
  id: string;
  adf_id: number;
  titol: string;
  descripcio: string | null;
  icona: PuntInteresIcona;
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
  icona: puntInteresIconaSchema,
  lat: latSchema,
  lon: lonSchema,
  visibilitat: puntInteresVisibilitatSchema.optional(),
});
export type PuntInteresCreate = z.infer<typeof puntInteresCreateSchema>;

export const puntInteresUpdateSchema = z.object({
  adf_id: z.coerce.number().int().positive().optional(),
  titol: z.string().trim().min(1).max(200).optional(),
  descripcio: z.string().max(2000).nullable().optional(),
  icona: puntInteresIconaSchema.optional(),
  lat: latSchema.optional(),
  lon: lonSchema.optional(),
  visibilitat: puntInteresVisibilitatSchema.optional(),
});
export type PuntInteresUpdate = z.infer<typeof puntInteresUpdateSchema>;

export const puntsInteresQuerySchema = z.object({
  adf: z.coerce.number().int().positive().optional(),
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
