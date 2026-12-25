import { asc, eq, inArray, sql } from "drizzle-orm";

import type {
  FederationAdf,
  FederationAnnouncement,
  FederationAnnouncementAttachment,
} from "@territoriadf/contracts/federations";

import { db } from "../index.js";
import {
  adfs,
  federationAnnouncementAdfs,
  federationAnnouncementAttachments,
  federationAnnouncementReads,
  federationAnnouncements,
} from "../schema.js";

type AnnouncementBase = Omit<
  FederationAnnouncement,
  "adfs" | "read_at" | "read_count" | "attachment"
>;

/**
 * Filtre de visibilitat: sense filtre veu tot; amb `adfId`, només els
 * comunicats destinats a aquella ADF. Sense ADF no se'n veu cap.
 */
export function announcementVisibility(visible?: { adfId: number | null }) {
  if (visible === undefined) {
    return undefined;
  }
  if (visible.adfId === null) {
    return sql`0`;
  }
  return inArray(
    federationAnnouncements.id,
    db
      .select({ id: federationAnnouncementAdfs.announcement_id })
      .from(federationAnnouncementAdfs)
      .where(eq(federationAnnouncementAdfs.adf_id, visible.adfId)),
  );
}

/**
 * Afegeix a cada comunicat les ADFs destinatàries, si l'usuari l'ha llegit,
 * quants l'han llegit i les metadades del seu adjunt. Són consultes petites per
 * a tota la llista.
 */
export function withAnnouncementExtras(
  rows: AnnouncementBase[],
  userId: string,
): FederationAnnouncement[] {
  if (rows.length === 0) {
    return [];
  }
  const ids = rows.map((row) => row.id);
  const readCount = new Map<string, number>();
  const ownRead = new Map<string, string>();
  for (const row of db
    .select({
      announcement_id: federationAnnouncementReads.announcement_id,
      user_id: federationAnnouncementReads.user_id,
      read_at: federationAnnouncementReads.read_at,
    })
    .from(federationAnnouncementReads)
    .where(inArray(federationAnnouncementReads.announcement_id, ids))
    .all()) {
    readCount.set(row.announcement_id, (readCount.get(row.announcement_id) ?? 0) + 1);
    if (row.user_id === userId) {
      ownRead.set(row.announcement_id, row.read_at);
    }
  }
  const adfsByAnnouncement = new Map<string, FederationAdf[]>();
  for (const row of db
    .select({
      announcement_id: federationAnnouncementAdfs.announcement_id,
      id: adfs.id,
      nom: adfs.nom,
    })
    .from(federationAnnouncementAdfs)
    .innerJoin(adfs, eq(federationAnnouncementAdfs.adf_id, adfs.id))
    .where(inArray(federationAnnouncementAdfs.announcement_id, ids))
    .orderBy(asc(adfs.id))
    .all()) {
    const list = adfsByAnnouncement.get(row.announcement_id) ?? [];
    list.push({ id: row.id, nom: row.nom });
    adfsByAnnouncement.set(row.announcement_id, list);
  }
  const attachmentByAnnouncement = new Map<string, FederationAnnouncementAttachment>();
  for (const row of db
    .select({
      announcement_id: federationAnnouncementAttachments.announcement_id,
      filename: federationAnnouncementAttachments.filename,
      mime_type: federationAnnouncementAttachments.mime_type,
      size: federationAnnouncementAttachments.size,
      uploaded_at: federationAnnouncementAttachments.uploaded_at,
    })
    .from(federationAnnouncementAttachments)
    .where(inArray(federationAnnouncementAttachments.announcement_id, ids))
    .all()) {
    attachmentByAnnouncement.set(row.announcement_id, {
      filename: row.filename,
      mime_type: row.mime_type,
      size: row.size,
      uploaded_at: row.uploaded_at,
    });
  }
  return rows.map((row) => ({
    ...row,
    adfs: adfsByAnnouncement.get(row.id) ?? [],
    read_at: ownRead.get(row.id) ?? null,
    read_count: readCount.get(row.id) ?? 0,
    attachment: attachmentByAnnouncement.get(row.id) ?? null,
  }));
}
