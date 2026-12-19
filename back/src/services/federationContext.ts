import type { FederationRole } from "@territoriadf/contracts/permissions";

import { AdfsRepository } from "../db/repositories/adfsRepository.js";
import { FederationRepository } from "../db/repositories/federationsRepository.js";

export type FederationContext = {
  federation_id: number | null;
  federation_role: FederationRole | null;
};

/**
 * Federació efectiva d'un usuari: la del rol de federació si en té i la seva
 * ADF hi pertany; si no, la federació de la seva ADF (només lectura). Així un
 * membre amb el rol retirat deixa de tenir permisos de federació al moment.
 */
export function federationContextForUser(user: {
  id: string;
  adf_id: number | null;
}): FederationContext {
  const adfFederationId =
    user.adf_id !== null ? AdfsRepository.findFederationId(user.adf_id) : null;
  const member = FederationRepository.findMemberByUserId(user.id);
  if (member && adfFederationId === member.federation_id) {
    return { federation_id: member.federation_id, federation_role: member.role as FederationRole };
  }
  return { federation_id: adfFederationId, federation_role: null };
}
