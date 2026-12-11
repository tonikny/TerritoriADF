// Registre d'auditoria (ADR 0022 i ADR 0032): només s'hi afegeixen files i, quan
// toca, se n'esborren les caducades. Cap actualització: el que va passar, va passar.
import type { AuditDetails } from "@territoriadf/contracts/audit";
import { and, desc, eq, lt, ne } from "drizzle-orm";

import { db } from "../index.js";
import { auditLog } from "../schema.js";

export type AuditEntity = "hidrant" | "incidencia" | "usuari" | "adf" | "telegram_bot";

/** Una fila a punt d'escriure; l'id el posa la BD. */
export interface AuditInsert {
  at: string;
  actor_id: string;
  /** Nom de l'actor en el moment de l'acció. */
  actor_name?: string | null;
  effective_actor_id: string | null;
  action: string;
  entity: AuditEntity;
  entity_id: string | null;
  adf_id: number | null;
  summary: string;
  /** Canvis «abans → després»; `null` si l'acció no en té. */
  details?: AuditDetails | null;
}

export interface AuditRow extends Required<AuditInsert> {
  id: number;
}

export interface AuditQuery {
  limit?: number;
  entity?: AuditEntity;
  entityId?: string;
  adfId?: number;
}

export const AuditRepository = {
  insert(row: AuditInsert): void {
    db.insert(auditLog)
      .values({
        ...row,
        actor_name: row.actor_name ?? null,
        details: row.details ?? null,
      })
      .run();
  },

  /** Últimes accions, amb l'abast ADF que demani qui llegeix (null = global). */
  list(query: AuditQuery = {}): AuditRow[] {
    const where = and(
      query.entity === undefined ? undefined : eq(auditLog.entity, query.entity),
      query.entityId === undefined ? undefined : eq(auditLog.entity_id, query.entityId),
      query.adfId === undefined ? undefined : eq(auditLog.adf_id, query.adfId),
    );

    return db
      .select()
      .from(auditLog)
      .where(where)
      .orderBy(desc(auditLog.at), desc(auditLog.id))
      .limit(query.limit ?? 100)
      .all();
  },

  /**
   * Retenció general: esborra el que és més vell que el tall. Amb
   * `exceptEntity`, deixa les files de l'entitat que té una altra política.
   */
  purgeBefore(iso: string, options: { exceptEntity?: AuditEntity } = {}): number {
    const before = lt(auditLog.at, iso);
    return db
      .delete(auditLog)
      .where(
        options.exceptEntity === undefined
          ? before
          : and(before, ne(auditLog.entity, options.exceptEntity)),
      )
      .run().changes;
  },

  /** Retenció d'una entitat, per a la que es guarda més que la resta. */
  purgeEntityBefore(entity: AuditEntity, iso: string): number {
    return db
      .delete(auditLog)
      .where(and(eq(auditLog.entity, entity), lt(auditLog.at, iso)))
      .run().changes;
  },
};
