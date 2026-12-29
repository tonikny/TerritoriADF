import { and, asc, count, desc, eq, inArray, notExists, notInArray } from "drizzle-orm";

import type { FederationAnnouncement } from "@territoriadf/contracts/federations";

import type { Db } from "../database.js";
import { db } from "../index.js";
import {
  federationAnnouncementAdfs,
  federationAnnouncementAttachments,
  federationAnnouncementReads,
  federationAnnouncements,
  users,
} from "../schema.js";
import { announcementVisibility, withAnnouncementExtras } from "./federationAnnouncementExtras.js";

export type FederationAnnouncementRow = typeof federationAnnouncements.$inferSelect;
export type FederationAnnouncementAttachmentRow =
  typeof federationAnnouncementAttachments.$inferSelect;

const announcementFields = {
  id: federationAnnouncements.id,
  federation_id: federationAnnouncements.federation_id,
  all_adfs: federationAnnouncements.all_adfs,
  titol: federationAnnouncements.titol,
  cos: federationAnnouncements.cos,
  creat_per: federationAnnouncements.creat_per,
  creat_at: federationAnnouncements.creat_at,
  actualitzat_at: federationAnnouncements.actualitzat_at,
  autor: users.username,
};

function findAnnouncementRow(id: string) {
  return db
    .select(announcementFields)
    .from(federationAnnouncements)
    .leftJoin(users, eq(federationAnnouncements.creat_per, users.id))
    .where(eq(federationAnnouncements.id, id))
    .get();
}

/** Condició dels comunicats visibles que l'usuari encara no ha llegit. */
function unreadWhere(
  federationId: number,
  visible: { adfId: number | null } | undefined,
  userId: string,
) {
  const readIds = db
    .select({ id: federationAnnouncementReads.announcement_id })
    .from(federationAnnouncementReads)
    .where(eq(federationAnnouncementReads.user_id, userId));
  return and(
    eq(federationAnnouncements.federation_id, federationId),
    announcementVisibility(visible),
    notInArray(federationAnnouncements.id, readIds),
  );
}

/**
 * Accés als comunicats de federació: llistes, lectures per usuari, adjunts i
 * altes, edicions i esborrats. Cap altra capa no importa l'esquema.
 */
export const FederationAnnouncementsRepository = {
  /**
   * Comunicats de la federació. Sense filtre retorna tots els comunicats (admin
   * i rol de federació); amb `visible.adfId` només els destinats a aquella ADF.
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
      .where(
        and(
          eq(federationAnnouncements.federation_id, federationId),
          announcementVisibility(visible),
        ),
      )
      .orderBy(desc(federationAnnouncements.creat_at))
      .all()
      .map((row) => ({ ...row, autor: row.autor ?? null }));
    return withAnnouncementExtras(rows, userId);
  },

  findAnnouncementById(id: string, userId: string): FederationAnnouncement | undefined {
    const row = findAnnouncementRow(id);
    if (!row) {
      return undefined;
    }
    return withAnnouncementExtras([{ ...row, autor: row.autor ?? null }], userId)[0];
  },

  /** ADFs destinatàries d'un comunicat, ordenades per id. */
  findAnnouncementAdfIds(id: string): number[] {
    return db
      .select({ adf_id: federationAnnouncementAdfs.adf_id })
      .from(federationAnnouncementAdfs)
      .where(eq(federationAnnouncementAdfs.announcement_id, id))
      .orderBy(asc(federationAnnouncementAdfs.adf_id))
      .all()
      .map((row) => row.adf_id);
  },

  /** Fila crua (sense lectura ni adjunt) per validar abans de respondre. */
  findRowById(id: string): FederationAnnouncementRow | undefined {
    return db
      .select()
      .from(federationAnnouncements)
      .where(eq(federationAnnouncements.id, id))
      .get();
  },

  /** `adfIds` nul vol dir totes les ADFs de la federació del comunicat. */
  insertAnnouncement(row: FederationAnnouncementRow, adfIds: number[] | null): void {
    db.transaction((tx) => {
      tx.insert(federationAnnouncements)
        .values({
          id: row.id,
          federation_id: row.federation_id,
          all_adfs: row.all_adfs,
          titol: row.titol,
          cos: row.cos,
          creat_per: row.creat_per,
          creat_at: row.creat_at,
          actualitzat_at: row.actualitzat_at,
        })
        .run();
      if (adfIds !== null) {
        tx.insert(federationAnnouncementAdfs)
          .values(adfIds.map((adfId) => ({ announcement_id: row.id, adf_id: adfId })))
          .run();
      }
    });
  },

  updateAnnouncement(
    id: string,
    changes: {
      titol?: string | undefined;
      cos?: string | undefined;
      adf_ids?: number[] | null | undefined;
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
    if (changes.adf_ids !== undefined) {
      update.all_adfs = changes.adf_ids === null;
    }
    db.transaction((tx) => {
      tx.update(federationAnnouncements)
        .set(update)
        .where(eq(federationAnnouncements.id, id))
        .run();
      if (changes.adf_ids !== undefined) {
        tx.delete(federationAnnouncementAdfs)
          .where(eq(federationAnnouncementAdfs.announcement_id, id))
          .run();
        if (changes.adf_ids !== null) {
          tx.insert(federationAnnouncementAdfs)
            .values(changes.adf_ids.map((adfId) => ({ announcement_id: id, adf_id: adfId })))
            .run();
        }
      }
    });
    return this.findAnnouncementById(id, userId);
  },

  deleteAnnouncement(id: string): number {
    return (
      db.delete(federationAnnouncements).where(eq(federationAnnouncements.id, id)).run().changes ??
      0
    );
  },

  /**
   * Esborra els comunicats destinats a ADFs concretes que s'han quedat sense cap,
   * dins la transacció de qui crida. Retorna els ids esborrats perquè pugui
   * treure els seus fitxers d'adjunt.
   */
  deleteAnnouncementsWithoutTargets(tx: Pick<Db, "select" | "delete">): string[] {
    const ids = tx
      .select({ id: federationAnnouncements.id })
      .from(federationAnnouncements)
      .where(
        and(
          eq(federationAnnouncements.all_adfs, false),
          notExists(
            tx
              .select({ id: federationAnnouncementAdfs.announcement_id })
              .from(federationAnnouncementAdfs)
              .where(eq(federationAnnouncementAdfs.announcement_id, federationAnnouncements.id)),
          ),
        ),
      )
      .all()
      .map((row) => row.id);
    if (ids.length > 0) {
      tx.delete(federationAnnouncements).where(inArray(federationAnnouncements.id, ids)).run();
    }
    return ids;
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
    const unread = db
      .select({ id: federationAnnouncements.id })
      .from(federationAnnouncements)
      .where(unreadWhere(federationId, visible, userId))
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
    return (
      db
        .select({ value: count() })
        .from(federationAnnouncements)
        .where(unreadWhere(federationId, visible, userId))
        .get()?.value ?? 0
    );
  },

  /** Crea o substitueix les metadades de l'adjunt d'un comunicat. */
  upsertAnnouncementAttachment(row: FederationAnnouncementAttachmentRow): void {
    db.insert(federationAnnouncementAttachments)
      .values({
        announcement_id: row.announcement_id,
        filename: row.filename,
        mime_type: row.mime_type,
        size: row.size,
        uploaded_at: row.uploaded_at,
      })
      .onConflictDoUpdate({
        target: federationAnnouncementAttachments.announcement_id,
        set: {
          filename: row.filename,
          mime_type: row.mime_type,
          size: row.size,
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

  /** Ids dels comunicats que tenen adjunt, per reconciliar els fitxers. */
  findAnnouncementAttachmentIds(): string[] {
    return db
      .select({ announcement_id: federationAnnouncementAttachments.announcement_id })
      .from(federationAnnouncementAttachments)
      .all()
      .map((row) => row.announcement_id);
  },
};
