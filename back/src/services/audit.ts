// Escriptor únic de l'auditoria (ADR 0022 i ADR 0032). Es crida des de les rutes
// de mutació i no des dels repositoris: el repositori no sap qui és l'actor ni si
// la petició ve d'un «veure com». El resum és text, mai el cos de la petició.
import type { FastifyRequest } from "fastify";
import type { AuditChange, AuditDetails } from "@territoriadf/contracts/audit";

import { AuditRepository, type AuditEntity } from "../db/repositories/auditRepository.js";

/** Longitud màxima del resum: cap dada personal gran no ha de quedar-hi. */
const SUMMARY_MAX = 500;

/** El nom de l'usuari és curt, però no ha de créixer sense límit. */
const ACTOR_NAME_MAX = 100;

/** Un valor d'un canvi no ha de portar un text sencer (observacions llargues). */
const CHANGE_VALUE_MAX = 200;

/** Tants canvis com camps té un hidrant; més enllà és soroll o un error. */
const CHANGE_COUNT_MAX = 20;

export interface AuditEvent {
  /** Acció estable (`hidrant.create`, `usuari.role`…), en anglès. */
  action: string;
  entity: AuditEntity;
  entityId?: string | number | null;
  /** ADF de la fila afectada, encara que sigui null (admin global). */
  adfId?: number | null;
  /** Què ha canviat, en català i sense dades sensibles. */
  summary: string;
  /** Camps amb l'«abans → després», si l'acció els pot comparar. */
  details?: AuditChange[] | null;
}

function shortValue(value: string | null): string | null {
  if (value === null) {
    return null;
  }
  return value.length > CHANGE_VALUE_MAX ? `${value.slice(0, CHANGE_VALUE_MAX - 1)}…` : value;
}

/**
 * Normalitza els canvis abans de desar-los. Els valors es tallen perquè una
 * observació llarga no faci créixer la fila sense límit.
 */
function auditDetails(changes: AuditChange[] | null | undefined): AuditDetails | null {
  if (!changes || changes.length === 0) {
    return null;
  }
  return {
    changes: changes.slice(0, CHANGE_COUNT_MAX).map((change) => ({
      field: change.field.slice(0, 60),
      from: shortValue(change.from),
      to: shortValue(change.to),
    })),
  };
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
      // El nom es desa amb la fila: si l'usuari es renombra o s'esborra, el
      // registre continua dient qui va fer el canvi.
      actor_name: actor.username.slice(0, ACTOR_NAME_MAX),
      // Amb «veure com» l'actor real i l'efectiu són la mateixa persona: el que
      // canvia és el rol aplicat. El camp hi és per a una impersonació futura.
      effective_actor_id: request.viewAs ? actor.id : null,
      action: event.action,
      entity: event.entity,
      entity_id:
        event.entityId === undefined || event.entityId === null ? null : String(event.entityId),
      adf_id: event.adfId ?? null,
      summary: event.summary.slice(0, SUMMARY_MAX),
      details: auditDetails(event.details),
    });
  } catch (error) {
    request.log.error({ error, action: event.action }, "No s'ha pogut desar l'auditoria");
  }
}
