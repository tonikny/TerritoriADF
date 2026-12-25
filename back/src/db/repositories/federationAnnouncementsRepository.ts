import { and, count, desc, eq, inArray, isNull, notInArray, or } from "drizzle-orm";

import type {
  FederationAnnouncement,
  FederationAnnouncementAttachment,
} from "@territoriadf/contracts/federations";

import { db } from "../index.js";
import {
  adfs,
  federationAnnouncementAttachments,
  federationAnnouncementReads,
  federationAnnouncements,
  users,
} from "../schema.js";

export type FederationAnnouncementRow = typeof federationAnnouncements.$inferSelect;
export type FederationAnnouncementAttachmentRow =
  typeof federationAnnouncementAttachments.$inferSelect;

type AnnouncementBase = Omit<FederationAnnouncement, "read_at" | "read_count" | "attachment">;

/** Filtre de visibilitat: sense filtre veu tot; amb `adfId`, només generals i de l'ADF. */
function announcementVisibility(visible?: { adfId: number | null }) {
  if (visible === undefined) {
    return undefined;
  }
  return visible.adfId === null
    ? isNull(federationAnnouncements.adf_id)
    : or(isNull(federationAnnouncements.adf_id), eq(federationAnnouncements.adf_id, visible.adfId));
}

/**
 * Afegeix a cada comunicat si l'usuari l'ha llegit, quants l'han llegit i les
 * metadades del seu adjunt. Es fan tres consultes petites per a tota la llista.
 */
function withAnnouncementExtras(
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
    read_at: ownRead.get(row.id) ?? null,
    read_count: readCount.get(row.id) ?? 0,
    attachment: attachmentByAnnouncement.get(row.id) ?? null,
  }));
}

const announcementFields = {
  id: federationAnnouncements.id,
  federation_id: federationAnnouncements.federation_id,
  adf_id: federationAnnouncements.adf_id,
  titol: federationAnnouncements.titol,
  cos: federationAnnouncements.cos,
  creat_per: federationAnnouncements.creat_per,
  creat_at: federationAnnouncements.creat_at,
  actualitzat_at: federationAnnouncements.actualitzat_at,
  autor: users.username,
  adf_nom: adfs.nom,
};

function findAnnouncementRow(id: string) {
  return db
    .select(announcementFields)
    .from(federationAnnouncements)
    .leftJoin(users, eq(federationAnnouncements.creat_per, users.id))
    .leftJoin(adfs, eq(federationAnnouncements.adf_id, adfs.id))
    .where(eq(federationAnnouncements.id, id))
    .get();
}

/**
 * Accés als comunicats de federació: llistes, lectures per usuari, adjunts i
 * altes, edicions i esborrats. Cap altra capa no importa l'esquema.
 */
export const FederationAnnouncementsRepository = {
  /**
   * Comunicats de la federació. Sense filtre retorna tots els comunicats (admin
   * i rol de federació); amb `visible.adfId` només els generals i els destinats
   * a aquella ADF.
   */
  findAnnouncements(
    federationId: number,
    visible: { adfId: number | null } | undefined,
    userId: string,
  ): FederationAnnouncement[] {
    const rows = db
      .select(announcementFields)
      .from(federationAnnouncements)
      .leftJoin(users, eq(federationAnnouncements.creat_per, users.id))
      .leftJoin(adfs, eq(federationAnnouncements.adf_id, adfs.id))
      .where(
        and(
          eq(federationAnnouncements.federation_id, federationId),
          announcementVisibility(visible),
        ),
      )
      .orderBy(desc(federationAnnouncements.creat_at))
      .all()
      .map((row) => ({ ...row, autor: row.autor ?? null, adf_nom: row.adf_nom ?? null }));
    return withAnnouncementExtras(rows, userId);
  },

  findAnnouncementById(id: string, userId: string): FederationAnnouncement | undefined {
    const row = findAnnouncementRow(id);
    if (!row) {
      return undefined;
    }
    return withAnnouncementExtras(
      [{ ...row, autor: row.autor ?? null, adf_nom: row.adf_nom ?? null }],
      userId,
    )[0];
  },

  /** Fila crua (sense lectura ni adjunt) per validar abans de respondre. */
  findRowById(id: string): FederationAnnouncementRow | undefined {
    return db
      .select()
      .from(federationAnnouncements)
      .where(eq(federationAnnouncements.id, id))
      .get();
  },

  insertAnnouncement(row: FederationAnnouncementRow): void {
    db.insert(federationAnnouncements)
      .values({
        id: row.id,
        federation_id: row.federation_id,
        adf_id: row.adf_id,
        titol: row.titol,
        cos: row.cos,
        creat_per: row.creat_per,
        creat_at: row.creat_at,
        actualitzat_at: row.actualitzat_at,
      })
      .run();
  },

  updateAnnouncement(
    id: string,
    changes: {
      titol?: string | undefined;
      cos?: string | undefined;
      adf_id?: number | null | undefined;
    },
    actualitzatAt: string,
    userId: string,
  ): FederationAnnouncement | undefined {
    const update: Partial<typeof federationAnnouncements.$inferInsert> = {
      actualitzat_at: actualitzatAt,
    };
    if (changes.titol !== undefined) {
      update.titol = changes.titol;
    }
    if (changes.cos !== undefined) {
      update.cos = changes.cos;
    }
    if (changes.adf_id !== undefined) {
      update.adf_id = changes.adf_id;
    }
    db.update(federationAnnouncements).set(update).where(eq(federationAnnouncements.id, id)).run();
    return this.findAnnouncementById(id, userId);
  },

  deleteAnnouncement(id: string): number {
    return (
      db.delete(federationAnnouncements).where(eq(federationAnnouncements.id, id)).run().changes ??
      0
    );
  },

  /** Marca un comunicat com a llegit per a l'usuari (idempotent: no sobreescriu la data). */
  markAnnouncementRead(announcementId: string, userId: string, readAt: string): void {
    db.insert(federationAnnouncementReads)
      .values({ announcement_id: announcementId, user_id: userId, read_at: readAt })
      .onConflictDoNothing()
      .run();
  },

  /**
   * Marca com a llegit tots els comunicats visibles que l'usuari encara no ha
   * llegit. Retorna quants n'ha marcat.
   */
  markAllAnnouncementsRead(
    federationId: number,
    visible: { adfId: number | null } | undefined,
    userId: string,
    readAt: string,
  ): number {
    const readIds = db
      .select({ id: federationAnnouncementReads.announcement_id })
      .from(federationAnnouncementReads)
      .where(eq(federationAnnouncementReads.user_id, userId));
    const unread = db
      .select({ id: federationAnnouncements.id })
      .from(federationAnnouncements)
      .where(
        and(
          eq(federationAnnouncements.federation_id, federationId),
          announcementVisibility(visible),
          notInArray(federationAnnouncements.id, readIds),
        ),
      )
      .all();
    if (unread.length === 0) {
      return 0;
    }
    db.insert(federationAnnouncementReads)
      .values(unread.map((row) => ({ announcement_id: row.id, user_id: userId, read_at: readAt })))
      .onConflictDoNothing()
      .run();
    return unread.length;
  },

  /** Comunicats visibles que l'usuari de la sessió encara no ha marcat com a llegits. */
  countUnreadAnnouncements(
    federationId: number,
    visible: { adfId: number | null } | undefined,
    userId: string,
  ): number {
    const readIds = db
      .select({ id: federationAnnouncementReads.announcement_id })
      .from(federationAnnouncementReads)
      .where(eq(federationAnnouncementReads.user_id, userId));
    return (
      db
        .select({ value: count() })
        .from(federationAnnouncements)
        .where(
          and(
            eq(federationAnnouncements.federation_id, federationId),
            announcementVisibility(visible),
            notInArray(federationAnnouncements.id, readIds),
          ),
        )
        .get()?.value ?? 0
    );
  },

  /** Crea o substitueix l'adjunt d'un comunicat. */
  upsertAnnouncementAttachment(row: FederationAnnouncementAttachmentRow): void {
    db.insert(federationAnnouncementAttachments)
      .values({
        announcement_id: row.announcement_id,
        filename: row.filename,
        mime_type: row.mime_type,
        size: row.size,
        data: row.data,
        uploaded_at: row.uploaded_at,
      })
      .onConflictDoUpdate({
        target: federationAnnouncementAttachments.announcement_id,
        set: {
          filename: row.filename,
          mime_type: row.mime_type,
          size: row.size,
          data: row.data,
          uploaded_at: row.uploaded_at,
        },
      })
      .run();
  },

  findAnnouncementAttachment(
    announcementId: string,
  ): FederationAnnouncementAttachmentRow | undefined {
    return db
      .select()
      .from(federationAnnouncementAttachments)
      .where(eq(federationAnnouncementAttachments.announcement_id, announcementId))
      .get();
  },

  deleteAnnouncementAttachment(announcementId: string): number {
    return (
      db
        .delete(federationAnnouncementAttachments)
        .where(eq(federationAnnouncementAttachments.announcement_id, announcementId))
        .run().changes ?? 0
    );
  },
};
