import { z } from "zod";
import { FEDERATION_ATTACHMENT_MAX_BYTES } from "@territoriadf/contracts/federations";

import {
  FederationAnnouncementsRepository,
  type FederationAnnouncementRow,
} from "../db/repositories/federationAnnouncementsRepository.js";
import { NotFoundError } from "../errors.js";

export const announcementParamsSchema = z.object({
  id: z.coerce.number().int().positive(),
  announcementId: z.string().min(1),
});

/** Marge sobre la mida base64 màxima perquè el límit de cos no tallem un fitxer vàlid. */
export const ATTACHMENT_BODY_LIMIT = Math.ceil(FEDERATION_ATTACHMENT_MAX_BYTES / 3) * 4 + 1024;

export function findAnnouncementOrThrow(federationId: number, announcementId: string) {
  const existing = FederationAnnouncementsRepository.findRowById(announcementId);
  if (!existing || existing.federation_id !== federationId) {
    throw new NotFoundError("Comunicat no trobat", "COMUNICAT_NOT_FOUND");
  }
  return existing;
}

/** Es llança 404 també quan el comunicat existeix però és d'una altra ADF. */
export function assertAnnouncementVisible(
  user: { role: string; federation_role: string | null; adf_id: number | null },
  announcement: FederationAnnouncementRow,
): void {
  const seesAll = user.role === "admin" || user.federation_role === "federacio";
  if (!seesAll && announcement.adf_id !== null && announcement.adf_id !== user.adf_id) {
    throw new NotFoundError("Comunicat no trobat", "COMUNICAT_NOT_FOUND");
  }
}
