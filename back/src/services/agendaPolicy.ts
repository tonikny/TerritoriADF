import type { AgendaEvent } from "@territoriadf/contracts/agenda";

import { AgendaRepository } from "../db/repositories/agendaRepository.js";
import { BadRequestError, ForbiddenError, NotFoundError } from "../errors.js";
import { effectivePermissions } from "../permissions.js";

export type AgendaRequester = {
  id: string;
  role: string;
  adf_id: number | null;
  federation_id: number | null;
  federation_role: string | null;
};

const AUDITED_FIELDS = [
  "titol",
  "descripcio",
  "tipus",
  "inici",
  "fi",
  "tot_el_dia",
  "lloc",
  "visibilitat",
  "federation_id",
  "recordatori_minuts",
] as const;

export function assertRange(inici: string, fi: string): void {
  if (Date.parse(fi) < Date.parse(inici)) {
    throw new BadRequestError(
      "La data de fi ha de ser igual o posterior a la d'inici",
      "BAD_REQUEST",
    );
  }
}

/**
 * Un esdeveniment de federació el gestiona l'admin o el rol de federació de la
 * mateixa federació. Un de privat o compartit, l'ADF creadora o l'admin.
 */
export function assertManageable(event: AgendaEvent, requester: AgendaRequester): void {
  if (requester.role === "admin") {
    return;
  }
  const permissions = effectivePermissions(requester.role, requester.federation_role);
  if (event.visibilitat === "FEDERACIO") {
    if (event.federation_id !== requester.federation_id) {
      throw new NotFoundError("Esdeveniment no trobat", "AGENDA_NOT_FOUND");
    }
    if (permissions.includes("manage_federation_agenda")) {
      return;
    }
    throw new ForbiddenError(
      "Només el rol de federació o l'admin poden modificar aquest esdeveniment",
      "AGENDA_FORBIDDEN",
    );
  }
  if (!permissions.includes("manage_agenda")) {
    throw new ForbiddenError(
      "No tens permisos per modificar aquest esdeveniment",
      "AGENDA_FORBIDDEN",
    );
  }
  if (requester.adf_id !== null && event.adf_id === requester.adf_id) {
    return;
  }
  if (event.visibilitat === "TOTES_ADFS") {
    throw new ForbiddenError(
      "Només l'ADF creadora o l'admin poden modificar aquest esdeveniment",
      "AGENDA_FORBIDDEN",
    );
  }
  // Privat d'una altra ADF: no se'n revela l'existència.
  throw new NotFoundError("Esdeveniment no trobat", "AGENDA_NOT_FOUND");
}

/**
 * L'esdeveniment és visible per a qui demana: admin, membre de l'ADF creadora,
 * qualsevol usuari amb sessió si és `TOTES_ADFS`, o membre de la mateixa
 * federació si és `FEDERACIO`. Si no, 404 per no revelar-ne l'existència.
 */
export function assertEventVisible(event: AgendaEvent, requester: AgendaRequester): void {
  if (requester.role === "admin") {
    return;
  }
  if (requester.adf_id !== null && event.adf_id === requester.adf_id) {
    return;
  }
  if (event.visibilitat === "TOTES_ADFS") {
    return;
  }
  if (
    event.visibilitat === "FEDERACIO" &&
    requester.federation_id !== null &&
    event.federation_id === requester.federation_id
  ) {
    return;
  }
  throw new NotFoundError("Esdeveniment no trobat", "AGENDA_NOT_FOUND");
}

/**
 * Convertir un esdeveniment de federació en un de l'ADF només ho pot fer
 * l'admin o la coordinació de l'ADF creadora; el rol de federació sol no el
 * pot treure de l'àmbit de la federació.
 */
export function assertVisibilityChange(
  event: AgendaEvent,
  nextVisibilitat: AgendaEvent["visibilitat"],
  requester: AgendaRequester,
): void {
  if (event.visibilitat !== "FEDERACIO" || nextVisibilitat === "FEDERACIO") {
    return;
  }
  if (requester.role === "admin") {
    return;
  }
  const permissions = effectivePermissions(requester.role, requester.federation_role);
  if (permissions.includes("manage_agenda") && requester.adf_id === event.adf_id) {
    return;
  }
  throw new ForbiddenError(
    "Només la coordinació de l'ADF creadora o l'admin poden treure la visibilitat de federació",
    "AGENDA_FORBIDDEN",
  );
}

function textOrNull(value: unknown): string | null {
  return value === null || value === undefined ? null : String(value);
}

export function changesBetween(
  before: AgendaEvent | null,
  after: AgendaEvent,
): Array<{
  field: string;
  from: string | null;
  to: string | null;
}> {
  const changes: Array<{ field: string; from: string | null; to: string | null }> = [];
  for (const field of AUDITED_FIELDS) {
    const from = before ? textOrNull(before[field]) : null;
    const to = textOrNull(after[field]);
    if (from !== to) {
      changes.push({ field, from, to });
    }
  }
  return changes;
}

export function findAgendaOrThrow(id: string): AgendaEvent {
  const event = AgendaRepository.findById(id);
  if (!event) {
    throw new NotFoundError("Esdeveniment no trobat", "AGENDA_NOT_FOUND");
  }
  return event;
}
