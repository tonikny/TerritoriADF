import { and, asc, eq, inArray, isNotNull, ne, notInArray } from "drizzle-orm";

import type {
  FederationAdf,
  FederationMember,
  FederationWithMembers,
} from "@territoriadf/contracts/federations";
import type { FederationRole } from "@territoriadf/contracts/permissions";

import { db } from "../index.js";
import {
  adfs,
  federationAnnouncementAdfs,
  federationAnnouncements,
  federationMembers,
  federations,
  users,
} from "../schema.js";

export type FederationRow = typeof federations.$inferSelect;
export type FederationMemberRow = typeof federationMembers.$inferSelect;

/**
 * Accés a les federacions, les seves ADFs i els membres amb rol de federació.
 * Els comunicats viuen a `federationAnnouncementsRepository.ts`. Cap altra capa
 * no importa l'esquema.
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

  /** Esborra la federació i retorna els ids dels comunicats que cauen amb ella. */
  delete(id: number): string[] {
    return db.transaction((tx) => {
      const announcementIds = tx
        .select({ id: federationAnnouncements.id })
        .from(federationAnnouncements)
        .where(eq(federationAnnouncements.federation_id, id))
        .all()
        .map((row) => row.id);
      tx.delete(federations).where(eq(federations.id, id)).run();
      return announcementIds;
    });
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
   * a la pertinença, i la treu de les destinatàries dels comunicats; els
   * comunicats que es queden sense cap ADF destinatària s'esborren.
   */
  setAdfs(federationId: number, adfIds: number[]): string[] {
    const unique = [...new Set(adfIds)];
    let removedAnnouncementIds: string[] = [];
    db.transaction((tx) => {
      if (unique.length > 0) {
        tx.update(adfs)
          .set({ federation_id: null })
          .where(and(eq(adfs.federation_id, federationId), notInArray(adfs.id, unique)))
          .run();
        tx.update(adfs).set({ federation_id: federationId }).where(inArray(adfs.id, unique)).run();
      } else {
        tx.update(adfs)
          .set({ federation_id: null })
          .where(eq(adfs.federation_id, federationId))
          .run();
      }
      const own = tx
        .select({ id: federationAnnouncements.id })
        .from(federationAnnouncements)
        .where(eq(federationAnnouncements.federation_id, federationId))
        .all()
        .map((row) => row.id);
      if (own.length > 0) {
        tx.delete(federationAnnouncementAdfs)
          .where(
            and(
              inArray(federationAnnouncementAdfs.announcement_id, own),
              unique.length > 0 ? notInArray(federationAnnouncementAdfs.adf_id, unique) : undefined,
            ),
          )
          .run();
        const withTargets = tx
          .select({ id: federationAnnouncementAdfs.announcement_id })
          .from(federationAnnouncementAdfs)
          .where(inArray(federationAnnouncementAdfs.announcement_id, own))
          .all()
          .map((row) => row.id);
        const orphanWhere = and(
          eq(federationAnnouncements.federation_id, federationId),
          eq(federationAnnouncements.all_adfs, false),
          withTargets.length > 0 ? notInArray(federationAnnouncements.id, withTargets) : undefined,
        );
        removedAnnouncementIds = tx
          .select({ id: federationAnnouncements.id })
          .from(federationAnnouncements)
          .where(orphanWhere)
          .all()
          .map((row) => row.id);
        if (removedAnnouncementIds.length > 0) {
          tx.delete(federationAnnouncements).where(orphanWhere).run();
        }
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
    return removedAnnouncementIds;
  },
};
