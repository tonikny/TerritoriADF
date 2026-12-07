// Escriptor únic de l'auditoria (ADR 0022). Es crida des de les rutes de
// mutació i no des dels repositoris: el repositori no sap qui és l'actor ni si
// la petició ve d'un «veure com». El resum és text, mai el cos de la petició.
import type { FastifyRequest } from "fastify";

import { AuditRepository, type AuditEntity } from "../db/repositories/auditRepository.js";

/** Longitud màxima del resum: cap dada personal gran no ha de quedar-hi. */
const SUMMARY_MAX = 500;

export interface AuditEvent {
  /** Acció estable (`hidrant.create`, `usuari.role`…), en anglès. */
  action: string;
  entity: AuditEntity;
  entityId?: string | number | null;
  /** ADF de la fila afectada, encara que sigui null (admin global). */
  adfId?: number | null;
  /** Què ha canviat, en català i sense dades sensibles. */
  summary: string;
}

/**
 * Desa una fila d'auditoria. No fa fallar la mutació si l'escriptura falla: el
 * canvi ja està fet i perdre'l per un registre seria pitjor; queda al log.
 */
export function audit(request: FastifyRequest, event: AuditEvent): void {
  const actor = request.authUser;
  if (!actor) {
    request.log.warn({ action: event.action }, "Auditoria sense actor: petició anònima");
    return;
  }

  try {
    AuditRepository.insert({
      at: new Date().toISOString(),
      actor_id: actor.id,
      // Amb «veure com» l'actor real i l'efectiu són la mateixa persona: el que
      // canvia és el rol aplicat. El camp hi és per a una impersonació futura.
      effective_actor_id: request.viewAs ? actor.id : null,
      action: event.action,
      entity: event.entity,
      entity_id:
        event.entityId === undefined || event.entityId === null ? null : String(event.entityId),
      adf_id: event.adfId ?? null,
      summary: event.summary.slice(0, SUMMARY_MAX),
    });
  } catch (error) {
    request.log.error({ error, action: event.action }, "No s'ha pogut desar l'auditoria");
  }
}
