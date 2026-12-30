import { z } from "./zod.js";

/** Entitats que poden tenir files a l'historial d'auditoria (llista única). */
export const AUDIT_ENTITIES = [
  "hidrant",
  "incidencia",
  "usuari",
  "adf",
  "telegram_bot",
  "agenda",
  "federacio",
  "comunicat",
  "punt_interes",
] as const;
export type AuditEntity = (typeof AUDIT_ENTITIES)[number];

/**
 * Un canvi d'un camp en una fila d'auditoria (ADR 0022 i ADR 0032).
 *
 * `from` i `to` són text perquè el registre serveix per a qualsevol entitat: un
 * estat de sincronització, l'estat operatiu d'un hidrant, una coordenada o un
 * camp del formulari. `null` vol dir que el camp no existia (abans de crear) o
 * que ha desaparegut (després d'esborrar).
 */
export const auditChangeSchema = z.object({
  field: z.string(),
  from: z.string().nullable(),
  to: z.string().nullable(),
});
export type AuditChange = z.infer<typeof auditChangeSchema>;

/**
 * Els canvis d'una acció, per pintar l'«abans → després» sense llegir el
 * `summary`. És opcional: una acció sense camps comparables (un sync, un enllaç
 * d'accés) no en té.
 */
export const auditDetailsSchema = z.object({
  changes: z.array(auditChangeSchema),
});
export type AuditDetails = z.infer<typeof auditDetailsSchema>;

/** Una fila de l'historial tal com la retorna l'API. */
export const auditEntrySchema = z.object({
  id: z.number(),
  at: z.string(),
  action: z.string(),
  actor_id: z.string(),
  /** Nom de l'usuari en el moment de l'acció; `null` a les files antigues. */
  actor_name: z.string().nullable(),
  summary: z.string(),
  details: auditDetailsSchema.nullable(),
});
export type AuditEntry = z.infer<typeof auditEntrySchema>;

/** Resposta de `GET /api/hidrants/:id/history`. */
export const hidrantHistorySchema = z.object({
  items: z.array(auditEntrySchema),
});
export type HidrantHistory = z.infer<typeof hidrantHistorySchema>;
