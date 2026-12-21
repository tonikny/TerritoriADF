import { and, asc, desc, eq, inArray, isNotNull, isNull, ne, notInArray, or } from "drizzle-orm";

import type {
  FederationAdf,
  FederationAnnouncement,
  FederationMember,
  FederationWithMembers,
} from "@territoriadf/contracts/federations";
import type { FederationRole } from "@territoriadf/contracts/permissions";

import { db } from "../index.js";
import { adfs, federationAnnouncements, federationMembers, federations, users } from "../schema.js";

export type FederationRow = typeof federations.$inferSelect;
export type FederationMemberRow = typeof federationMembers.$inferSelect;
export type FederationAnnouncementRow = typeof federationAnnouncements.$inferSelect;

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

/**
 * Accés a les federacions, les seves ADFs, els membres amb rol de federació i
 * els comunicats. Cap altra capa no importa l'esquema.
 */
export const FederationRepository = {
  findAll(): FederationRow[] {
    return db.select().from(federations).orderBy(asc(federations.nom)).all();
  },

  findById(id: number): FederationRow | undefined {
    return db.select().from(federations).where(eq(federations.id, id)).get();
  },

  create(nom: string): FederationRow {
    return db.insert(federations).values({ nom }).returning().get();
  },

  update(id: number, nom: string): void {
    db.update(federations).set({ nom }).where(eq(federations.id, id)).run();
  },

  delete(id: number): void {
    db.delete(federations).where(eq(federations.id, id)).run();
  },

  findAdfs(federationId: number): FederationAdf[] {
    return db
      .select({ id: adfs.id, nom: adfs.nom })
      .from(adfs)
      .where(eq(adfs.federation_id, federationId))
      .orderBy(asc(adfs.id))
      .all();
  },

  findDetailed(id: number): FederationWithMembers | undefined {
    const federation = this.findById(id);
    if (!federation) {
      return undefined;
    }
    return {
      ...federation,
      adfs: this.findAdfs(id),
      members: this.findMembers(id),
    };
  },

  findAllDetailed(): FederationWithMembers[] {
    const rows = this.findAll();
    const adfRows = db
      .select({ id: adfs.id, nom: adfs.nom, federation_id: adfs.federation_id })
      .from(adfs)
      .orderBy(asc(adfs.id))
      .all();
    const memberRows = this.findAllMembers();
    return rows.map((federation) => ({
      ...federation,
      adfs: adfRows
        .filter((adf) => adf.federation_id === federation.id)
        .map((adf) => ({ id: adf.id, nom: adf.nom })),
      members: memberRows
        .filter((member) => member.federation_id === federation.id)
        .map(({ user_id, username, adf_id, role }) => ({ user_id, username, adf_id, role })),
    }));
  },

  findAllMembers(): Array<FederationMember & { federation_id: number }> {
    return db
      .select({
        user_id: federationMembers.user_id,
        federation_id: federationMembers.federation_id,
        username: users.username,
        adf_id: users.adf_id,
        role: federationMembers.role,
      })
      .from(federationMembers)
      .innerJoin(users, eq(federationMembers.user_id, users.id))
      .orderBy(asc(users.username))
      .all()
      .map((row) => ({
        ...row,
        adf_id: row.adf_id ?? null,
        role: row.role as FederationRole,
      }));
  },

  findMembers(federationId: number): FederationMember[] {
    return db
      .select({
        user_id: federationMembers.user_id,
        username: users.username,
        adf_id: users.adf_id,
        role: federationMembers.role,
      })
      .from(federationMembers)
      .innerJoin(users, eq(federationMembers.user_id, users.id))
      .where(eq(federationMembers.federation_id, federationId))
      .orderBy(asc(users.username))
      .all()
      .map((row) => ({ ...row, adf_id: row.adf_id ?? null, role: row.role as FederationRole }));
  },

  findMemberByUserId(userId: string): FederationMemberRow | undefined {
    return db.select().from(federationMembers).where(eq(federationMembers.user_id, userId)).get();
  },

  addMember(federationId: number, userId: string): void {
    db.insert(federationMembers)
      .values({ user_id: userId, federation_id: federationId, role: "federacio" })
      .run();
  },

  removeMember(federationId: number, userId: string): number {
    return (
      db
        .delete(federationMembers)
        .where(
          and(
            eq(federationMembers.federation_id, federationId),
            eq(federationMembers.user_id, userId),
          ),
        )
        .run().changes ?? 0
    );
  },

  /**
   * Després d'un canvi d'ADF d'un usuari, la fila de `federation_members` només
   * es manté si la nova ADF continua dins la mateixa federació.
   */
  removeMemberIfAdfChanged(userId: string): void {
    const member = db
      .select({ federation_id: federationMembers.federation_id, adf_id: users.adf_id })
      .from(federationMembers)
      .innerJoin(users, eq(federationMembers.user_id, users.id))
      .where(eq(federationMembers.user_id, userId))
      .get();
    if (!member) {
      return;
    }
    const federationId =
      member.adf_id === null
        ? null
        : (db
            .select({ federation_id: adfs.federation_id })
            .from(adfs)
            .where(eq(adfs.id, member.adf_id))
            .get()?.federation_id ?? null);
    if (federationId !== member.federation_id) {
      db.delete(federationMembers).where(eq(federationMembers.user_id, userId)).run();
    }
  },

  /**
   * ADFs que ja són en una altra federació. Amb `federationId` nul·la (alta
   * d'una federació nova) qualsevol federació existent compta com a conflicte.
   */
  findConflictingAdfIds(adfIds: number[], federationId: number | null): number[] {
    if (adfIds.length === 0) {
      return [];
    }
    return db
      .select({ id: adfs.id })
      .from(adfs)
      .where(
        and(
          inArray(adfs.id, adfIds),
          isNotNull(adfs.federation_id),
          federationId === null ? undefined : ne(adfs.federation_id, federationId),
        ),
      )
      .all()
      .map((row) => row.id);
  },

  /**
   * Substitueix les ADFs de la federació. Treure una ADF de la federació també
   * li retira el rol de federació als seus usuaris, perquè el rol no sobrevisqui
   * a la pertinença, i esborra els comunicats destinats només a aquella ADF
   * (els comunicats generals es queden).
   */
  setAdfs(federationId: number, adfIds: number[]): void {
    const unique = [...new Set(adfIds)];
    db.transaction((tx) => {
      if (unique.length > 0) {
        tx.update(adfs)
          .set({ federation_id: null })
          .where(and(eq(adfs.federation_id, federationId), notInArray(adfs.id, unique)))
          .run();
        tx.update(adfs).set({ federation_id: federationId }).where(inArray(adfs.id, unique)).run();
        tx.delete(federationAnnouncements)
          .where(
            and(
              eq(federationAnnouncements.federation_id, federationId),
              isNotNull(federationAnnouncements.adf_id),
              notInArray(federationAnnouncements.adf_id, unique),
            ),
          )
          .run();
      } else {
        tx.update(adfs)
          .set({ federation_id: null })
          .where(eq(adfs.federation_id, federationId))
          .run();
        tx.delete(federationAnnouncements)
          .where(
            and(
              eq(federationAnnouncements.federation_id, federationId),
              isNotNull(federationAnnouncements.adf_id),
            ),
          )
          .run();
      }

      const members = tx
        .select({ user_id: federationMembers.user_id, adf_id: users.adf_id })
        .from(federationMembers)
        .innerJoin(users, eq(federationMembers.user_id, users.id))
        .where(eq(federationMembers.federation_id, federationId))
        .all();
      const keep = new Set(unique);
      const remove = members
        .filter((member) => member.adf_id === null || !keep.has(member.adf_id))
        .map((member) => member.user_id);
      if (remove.length > 0) {
        tx.delete(federationMembers).where(inArray(federationMembers.user_id, remove)).run();
      }
    });
  },

  /**
   * Comunicats de la federació. Sense filtre retorna tots els comunicats (admin
   * i rol de federació); amb `visible.adfId` només els generals i els destinats
   * a aquella ADF.
   */
  findAnnouncements(
    federationId: number,
    visible?: { adfId: number | null },
  ): FederationAnnouncement[] {
    const visibility =
      visible === undefined
        ? undefined
        : visible.adfId === null
          ? isNull(federationAnnouncements.adf_id)
          : or(
              isNull(federationAnnouncements.adf_id),
              eq(federationAnnouncements.adf_id, visible.adfId),
            );
    return db
      .select(announcementFields)
      .from(federationAnnouncements)
      .leftJoin(users, eq(federationAnnouncements.creat_per, users.id))
      .leftJoin(adfs, eq(federationAnnouncements.adf_id, adfs.id))
      .where(and(eq(federationAnnouncements.federation_id, federationId), visibility))
      .orderBy(desc(federationAnnouncements.creat_at))
      .all()
      .map((row) => ({ ...row, autor: row.autor ?? null, adf_nom: row.adf_nom ?? null }));
  },

  findAnnouncementById(id: string): FederationAnnouncement | undefined {
    const row = db
      .select(announcementFields)
      .from(federationAnnouncements)
      .leftJoin(users, eq(federationAnnouncements.creat_per, users.id))
      .leftJoin(adfs, eq(federationAnnouncements.adf_id, adfs.id))
      .where(eq(federationAnnouncements.id, id))
      .get();
    return row ? { ...row, autor: row.autor ?? null, adf_nom: row.adf_nom ?? null } : undefined;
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
    return this.findAnnouncementById(id);
  },

  deleteAnnouncement(id: string): number {
    return (
      db.delete(federationAnnouncements).where(eq(federationAnnouncements.id, id)).run().changes ??
      0
    );
  },
};
