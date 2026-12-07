import { and, desc, eq, gte, lte, sql, type SQL } from "drizzle-orm";

import type { AccessEvent, AccessEventResult } from "@territoriadf/contracts/monitoring";

import { db } from "../../index.js";
import { accessEvents } from "../../schema.js";
import { DEFAULT_LIMIT } from "./shared.js";

/** Registre d'accessos: escriure, llistar, comptar i agrupar per IP. */
export const accessRepository = {
  /** Registra un event d'accés (login, logout, canvi de contrasenya o enllaç). */
  recordAccess(event: AccessEvent): void {
    db.insert(accessEvents)
      .values({
        at: event.at,
        kind: event.kind,
        result: event.result,
        user_id: event.user_id,
        username: event.username,
        ip: event.ip,
        user_agent: event.user_agent,
        request_id: event.request_id,
      })
      .run();
  },

  listAccess(
    options: {
      from?: string;
      to?: string;
      result?: AccessEventResult;
      username?: string;
      limit?: number;
    } = {},
  ): AccessEvent[] {
    const conditions: SQL[] = [];
    if (options.from) {
      conditions.push(gte(accessEvents.at, options.from));
    }
    if (options.to) {
      conditions.push(lte(accessEvents.at, options.to));
    }
    if (options.result) {
      conditions.push(eq(accessEvents.result, options.result));
    }
    if (options.username) {
      conditions.push(eq(accessEvents.username, options.username));
    }

    return db
      .select()
      .from(accessEvents)
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(accessEvents.at))
      .limit(options.limit ?? DEFAULT_LIMIT)
      .all() as AccessEvent[];
  },

  /**
   * Accessos per IP d'un resultat des de `from`, de la IP amb més a la que menys:
   * és el que distingeix un atac d'una persona que s'equivoca de contrasenya.
   */
  accessByIp(from: string, result: AccessEventResult): { ip: string | null; total: number }[] {
    return db
      .select({ ip: accessEvents.ip, total: sql<number>`count(*)` })
      .from(accessEvents)
      .where(and(gte(accessEvents.at, from), eq(accessEvents.result, result)))
      .groupBy(accessEvents.ip)
      .orderBy(desc(sql`count(*)`))
      .all();
  },

  /** Quants accessos compleixen el filtre, sense portar-se les files. */
  countAccess(options: { from?: string; to?: string; result?: AccessEventResult } = {}): number {
    const conditions: SQL[] = [];
    if (options.from) {
      conditions.push(gte(accessEvents.at, options.from));
    }
    if (options.to) {
      conditions.push(lte(accessEvents.at, options.to));
    }
    if (options.result) {
      conditions.push(eq(accessEvents.result, options.result));
    }

    const row = db
      .select({ total: sql<number>`count(*)` })
      .from(accessEvents)
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .get();

    return row?.total ?? 0;
  },
};
