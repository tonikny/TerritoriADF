import { z } from "zod";
import { FEDERATION_ATTACHMENT_MAX_BYTES } from "@territoriadf/contracts/federations";

import { AdfsRepository } from "../db/repositories/adfsRepository.js";
import {
  FederationAnnouncementsRepository,
  type FederationAnnouncementRow,
} from "../db/repositories/federationAnnouncementsRepository.js";
import { BadRequestError, NotFoundError } from "../errors.js";
import { decodeAttachment } from "../services/federationAttachments.js";
import {
  removeAttachmentFile,
  writeAttachmentFile,
} from "../services/federationAttachmentStore.js";

export const announcementParamsSchema = z.object({
  id: z.coerce.number().int().positive(),
  announcementId: z.string().min(1),
});

/** Marge sobre la mida base64 màxima perquè el límit de cos no tallem un fitxer vàlid. */
export const ATTACHMENT_BODY_LIMIT = Math.ceil(FEDERATION_ATTACHMENT_MAX_BYTES / 3) * 4 + 1024;

/**
 * Valida que totes les ADFs destinatàries siguin de la federació (la llista no
 * pot ser buida: ho assegura l'esquema).
 */
export function targetAdfIds(federationId: number, raw: number[]): number[] {
  const unique = [...new Set(raw)];
  for (const adfId of unique) {
    if (AdfsRepository.findFederationId(adfId) !== federationId) {
      throw new BadRequestError("Les ADF destinatàries no són de la federació");
    }
  }
  return unique;
}

/** Cert quan les dues llistes d'ADFs són iguals, sense mirar l'ordre. */
export function sameAdfIds(a: number[], b: number[]): boolean {
  return a.length === b.length && a.every((id) => b.includes(id));
}

/** Valida el contingut de l'adjunt abans d'escriure res a la BD. */
export function decodedAttachment(attachment: { mime_type: string; data_base64: string }): {
  bytes: Buffer;
} {
  const decoded = decodeAttachment(attachment.data_base64, attachment.mime_type);
  if ("error" in decoded) {
    throw new BadRequestError(decoded.error);
  }
  return decoded;
}

/**
 * Desa el fitxer de l'adjunt (escriptura atòmica) i les seves metadades. Si la
 * BD falla, el fitxer es retira perquè no quedi orfe.
 */
export function saveAnnouncementAttachment(
  announcementId: string,
  attachment: { filename: string; mime_type: string },
  bytes: Buffer,
  timestamp: string,
): void {
  writeAttachmentFile(announcementId, bytes);
  try {
    FederationAnnouncementsRepository.upsertAnnouncementAttachment({
      announcement_id: announcementId,
      filename: attachment.filename,
      mime_type: attachment.mime_type,
      size: bytes.length,
      uploaded_at: timestamp,
    });
  } catch (err) {
    removeAttachmentFile(announcementId);
    throw err;
  }
}

export function findAnnouncementOrThrow(federationId: number, announcementId: string) {
  const existing = FederationAnnouncementsRepository.findRowById(announcementId);
  if (!existing || existing.federation_id !== federationId) {
    throw new NotFoundError("Comunicat no trobat", "COMUNICAT_NOT_FOUND");
  }
  return existing;
}

/** Cert per a l'admin i el rol de federació: veuen tots els comunicats. */
export function seesAllAnnouncements(user: {
  role: string;
  federation_role: string | null;
}): boolean {
  return user.role === "admin" || user.federation_role === "federacio";
}

/** Es llança 404 també quan el comunicat existeix però no és per a cap ADF de l'usuari. */
export function assertAnnouncementVisible(
  user: { role: string; federation_role: string | null; adf_id: number | null },
  announcement: FederationAnnouncementRow,
): void {
  if (seesAllAnnouncements(user) || announcement.all_adfs) {
    return;
  }
  const targets = FederationAnnouncementsRepository.findAnnouncementAdfIds(announcement.id);
  if (user.adf_id === null || !targets.includes(user.adf_id)) {
    throw new NotFoundError("Comunicat no trobat", "COMUNICAT_NOT_FOUND");
  }
}
