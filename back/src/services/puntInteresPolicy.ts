import type { PuntInteres, PuntInteresVisibilitat } from "@territoriadf/contracts/puntsInteres";

import { PuntsInteresRepository } from "../db/repositories/puntsInteresRepository.js";
import { ForbiddenError, NotFoundError } from "../errors.js";
import { effectivePermissions } from "../permissions.js";

export type PuntInteresRequester = {
  id: string;
  role: string;
  adf_id: number | null;
  federation_role: string | null;
};

const NOT_FOUND_MESSAGE = "Punt d'interès no trobat";

export function findPuntInteresOrThrow(id: string): PuntInteres {
  const punt = PuntsInteresRepository.findById(id);
  if (!punt) {
    throw new NotFoundError(NOT_FOUND_MESSAGE, "PUNT_INTERES_NOT_FOUND");
  }
  return punt;
}

/**
 * Un punt el pot veure l'admin, l'ADF creadora o qualsevol sessió si és
 * `TOTES_ADFS`. Un d'ADF_PRIVADA d'una altra ADF no se'n revela l'existència.
 */
function ownsOrAdmin(punt: PuntInteres, requester: PuntInteresRequester): boolean {
  return (
    requester.role === "admin" || (requester.adf_id !== null && punt.adf_id === requester.adf_id)
  );
}

export function assertPuntInteresVisible(punt: PuntInteres, requester: PuntInteresRequester): void {
  if (ownsOrAdmin(punt, requester) || punt.visibilitat === "TOTES_ADFS") {
    return;
  }
  throw new NotFoundError(NOT_FOUND_MESSAGE, "PUNT_INTERES_NOT_FOUND");
}

/**
 * Només l'ADF creadora o l'admin poden editar o esborrar un punt. El d'una
 * altra ADF compartit respon 403; el privat, 404 (no se'n revela l'existència).
 */
export function assertPuntInteresManageable(
  punt: PuntInteres,
  requester: PuntInteresRequester,
): void {
  if (ownsOrAdmin(punt, requester)) {
    return;
  }
  if (punt.visibilitat === "TOTES_ADFS") {
    throw new ForbiddenError(
      "Només l'ADF creadora o l'admin poden modificar aquest punt d'interès",
      "PUNT_INTERES_FORBIDDEN",
    );
  }
  throw new NotFoundError(NOT_FOUND_MESSAGE, "PUNT_INTERES_NOT_FOUND");
}

/**
 * Publicar (`TOTES_ADFS`) o retirar la visibilitat compartida demana
 * `publish_punt_interes`. Editar la resta de camps d'un punt compartit propi
 * no canvia la visibilitat i no ho demana.
 */
export function assertPuntInteresVisibilityChange(
  punt: PuntInteres,
  nextVisibilitat: PuntInteresVisibilitat,
  requester: PuntInteresRequester,
): void {
  if (nextVisibilitat === punt.visibilitat) {
    return;
  }
  const permissions = effectivePermissions(requester.role, requester.federation_role);
  if (permissions.includes("publish_punt_interes")) {
    return;
  }
  throw new ForbiddenError(
    "No tens permisos per publicar o retirar la visibilitat d'un punt d'interès",
    "PUNT_INTERES_FORBIDDEN",
  );
}

const AUDITED_FIELDS = ["titol", "descripcio", "icona", "lat", "lon", "visibilitat"] as const;

function textOrNull(value: unknown): string | null {
  return value === null || value === undefined ? null : String(value);
}

export function puntInteresChanges(
  before: PuntInteres | null,
  after: PuntInteres,
): Array<{ field: string; from: string | null; to: string | null }> {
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
