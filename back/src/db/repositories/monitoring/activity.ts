import { and, desc, gte, lte, sql, type SQL } from "drizzle-orm";

import type { UserActivityDay } from "@territoriadf/contracts/monitoring";

import { db } from "../../index.js";
import { userActivityDaily } from "../../schema.js";
import { DEFAULT_LIMIT } from "./shared.js";

/** Activitat diària per usuari: abocar el buffer i agregar per usuari. */
export const activityRepository = {
  /** Suma l'activitat per usuari del buffer de 60 s (`(day, user_id)`). */
  upsertActivity(rows: readonly UserActivityDay[]): void {
    if (rows.length === 0) {
      return;
    }

    db.transaction((tx) => {
      for (const row of rows) {
        tx.insert(userActivityDaily)
          .values(row)
          .onConflictDoUpdate({
            target: [userActivityDaily.day, userActivityDaily.user_id],
            set: {
              requests: sql`${userActivityDaily.requests} + excluded.requests`,
              // `max()` d'SQLite retorna NULL si un dels arguments ho és, així
              // que `max(last_at, excluded.last_at)` buidava l'hora que ja hi
              // era quan la fila anterior no en tenia. Amb `coalesce` a '' la
              // fila sense hora no guanya mai i `nullif` torna el NULL només
              // quan les dues mostres no en porten.
              last_at: sql`nullif(max(coalesce(${userActivityDaily.last_at}, ''), coalesce(excluded.last_at, '')), '')`,
            },
          })
          .run();
      }
    });
  },

  listActivity(options: { from?: string; to?: string; limit?: number } = {}): UserActivityDay[] {
    const conditions: SQL[] = [];
    if (options.from) {
      conditions.push(gte(userActivityDaily.day, options.from));
    }
    if (options.to) {
      conditions.push(lte(userActivityDaily.day, options.to));
    }

    return db
      .select()
      .from(userActivityDaily)
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(userActivityDaily.day))
      .limit(options.limit ?? DEFAULT_LIMIT)
      .all() as UserActivityDay[];
  },

  /**
   * Activitat del període agregada per usuari (`GROUP BY user_id`), els que més
   * han demanat primer. Mateix motiu que `statsByDay`: sumar-ho a SQL.
   */
  activityByUser(
    from: string,
    to: string,
    limit: number = 10,
  ): { user_id: string; requests: number; last_at: string | null }[] {
    return db
      .select({
        user_id: userActivityDaily.user_id,
        requests: sql<number>`sum(${userActivityDaily.requests})`,
        last_at: sql<string | null>`max(${userActivityDaily.last_at})`,
      })
      .from(userActivityDaily)
      .where(and(gte(userActivityDaily.day, from), lte(userActivityDaily.day, to)))
      .groupBy(userActivityDaily.user_id)
      .orderBy(desc(sql`sum(${userActivityDaily.requests})`))
      .limit(limit)
      .all();
  },

  /** Usuaris diferents amb activitat al període. */
  countActiveUsers(from: string, to: string): number {
    const row = db
      .select({ total: sql<number>`count(distinct ${userActivityDaily.user_id})` })
      .from(userActivityDaily)
      .where(and(gte(userActivityDaily.day, from), lte(userActivityDaily.day, to)))
      .get();

    return row?.total ?? 0;
  },
};
