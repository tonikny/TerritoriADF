import { asc, eq, inArray, or } from "drizzle-orm";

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
  users,
} from "../schema.js";

type AnnouncementBase = Omit<
  FederationAnnouncement,
  "adfs" | "read_at" | "read_count" | "adf_reads" | "attachment"
>;

/**
 * Filtre de visibilitat: sense filtre veu tot; amb `adfId`, els comunicats a
 * totes les ADFs de la federació i els destinats a aquella ADF.
 */
export function announcementVisibility(visible?: { adfId: number | null }) {
  if (visible === undefined) {
    return undefined;
  }
  const allAdfs = eq(federationAnnouncements.all_adfs, true);
  if (visible.adfId === null) {
    return allAdfs;
  }
  return or(
    allAdfs,
    inArray(
      federationAnnouncements.id,
      db
        .select({ id: federationAnnouncementAdfs.announcement_id })
        .from(federationAnnouncementAdfs)
        .where(eq(federationAnnouncementAdfs.adf_id, visible.adfId)),
    ),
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
  const readerCountByAdf = new Map<string, Map<number, number>>();
  for (const row of db
    .select({
      announcement_id: federationAnnouncementReads.announcement_id,
      user_id: federationAnnouncementReads.user_id,
      read_at: federationAnnouncementReads.read_at,
      adf_id: users.adf_id,
    })
    .from(federationAnnouncementReads)
    .innerJoin(users, eq(federationAnnouncementReads.user_id, users.id))
    .where(inArray(federationAnnouncementReads.announcement_id, ids))
    .all()) {
    readCount.set(row.announcement_id, (readCount.get(row.announcement_id) ?? 0) + 1);
    if (row.user_id === userId) {
      ownRead.set(row.announcement_id, row.read_at);
    }
    if (row.adf_id !== null) {
      const counts = readerCountByAdf.get(row.announcement_id) ?? new Map<number, number>();
      counts.set(row.adf_id, (counts.get(row.adf_id) ?? 0) + 1);
      readerCountByAdf.set(row.announcement_id, counts);
    }
  }
  const allFederationIds = rows.filter((row) => row.all_adfs).map((row) => row.federation_id);
  const adfsByFederation = new Map<number, FederationAdf[]>();
  if (allFederationIds.length > 0) {
    for (const adf of db
      .select({ id: adfs.id, nom: adfs.nom, federation_id: adfs.federation_id })
      .from(adfs)
      .where(inArray(adfs.federation_id, allFederationIds))
      .orderBy(asc(adfs.id))
      .all()) {
      if (adf.federation_id === null) {
        continue;
      }
      const list = adfsByFederation.get(adf.federation_id) ?? [];
      list.push({ id: adf.id, nom: adf.nom });
      adfsByFederation.set(adf.federation_id, list);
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
  const recipientAdfIds = new Set<number>();
  for (const list of [...adfsByFederation.values(), ...adfsByAnnouncement.values()]) {
    for (const adf of list) {
      recipientAdfIds.add(adf.id);
    }
  }
  const userCountByAdf = new Map<number, number>();
  if (recipientAdfIds.size > 0) {
    for (const row of db
      .select({ adf_id: users.adf_id })
      .from(users)
      .where(inArray(users.adf_id, [...recipientAdfIds]))
      .all()) {
      if (row.adf_id !== null) {
        userCountByAdf.set(row.adf_id, (userCountByAdf.get(row.adf_id) ?? 0) + 1);
      }
    }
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
  return rows.map((row) => {
    const adfs = row.all_adfs
      ? (adfsByFederation.get(row.federation_id) ?? [])
      : (adfsByAnnouncement.get(row.id) ?? []);
    const readers = readerCountByAdf.get(row.id);
    return {
      ...row,
      adfs,
      read_at: ownRead.get(row.id) ?? null,
      read_count: readCount.get(row.id) ?? 0,
      adf_reads: adfs.map((adf) => ({
        adf_id: adf.id,
        read_count: readers?.get(adf.id) ?? 0,
        user_count: userCountByAdf.get(adf.id) ?? 0,
      })),
      attachment: attachmentByAnnouncement.get(row.id) ?? null,
    };
  });
}
