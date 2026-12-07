import { and, desc, eq, gte, lte, sql, type SQL } from "drizzle-orm";

import type { RequestStat } from "@territoriadf/contracts/monitoring";

import { db } from "../../index.js";
import { requestStats } from "../../schema.js";
import { DEFAULT_LIMIT } from "./shared.js";

/**
 * Rutes que no entren al p95 de lectura, a més del monitoratge i l'autenticació
 * (filtrats amb `NOT LIKE` a `readingStats`): el SSE i les dues pseudo-rutes dels
 * 404 (`<unmatched>`) i del sostre del buffer (`<other>`), que són bots i no ús
 * de l'API.
 */
const NON_READING_ROUTES = ["/api/tracking/stream", "<unmatched>", "<other>"];

/** Resum diari de peticions: abocar el buffer, llistar i agregar. */
export const statsRepository = {
  /**
   * Suma el resum del buffer de 60 s. És `onConflictDoUpdate` sobre la clau
   * `(day, method, route)`: el flush mai no llegeix abans d'escriure i es pot
   * cridar tantes vegades com calgui.
   */
  upsertStats(rows: readonly RequestStat[]): void {
    if (rows.length === 0) {
      return;
    }

    db.transaction((tx) => {
      for (const row of rows) {
        tx.insert(requestStats)
          .values(row)
          .onConflictDoUpdate({
            target: [requestStats.day, requestStats.method, requestStats.route],
            set: {
              count: sql`${requestStats.count} + excluded.count`,
              errors: sql`${requestStats.errors} + excluded.errors`,
              total_ms: sql`${requestStats.total_ms} + excluded.total_ms`,
              max_ms: sql`max(${requestStats.max_ms}, excluded.max_ms)`,
              slow_count: sql`${requestStats.slow_count} + excluded.slow_count`,
              ms_le_50: sql`${requestStats.ms_le_50} + excluded.ms_le_50`,
              ms_le_100: sql`${requestStats.ms_le_100} + excluded.ms_le_100`,
              ms_le_300: sql`${requestStats.ms_le_300} + excluded.ms_le_300`,
              ms_le_1000: sql`${requestStats.ms_le_1000} + excluded.ms_le_1000`,
            },
          })
          .run();
      }
    });
  },

  listStats(options: { from?: string; to?: string; limit?: number } = {}): RequestStat[] {
    const conditions: SQL[] = [];
    if (options.from) {
      conditions.push(gte(requestStats.day, options.from));
    }
    if (options.to) {
      conditions.push(lte(requestStats.day, options.to));
    }

    return db
      .select()
      .from(requestStats)
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(requestStats.day))
      .limit(options.limit ?? DEFAULT_LIMIT)
      .all() as RequestStat[];
  },

  /**
   * Sumes per dia del període (`GROUP BY day`), per a la sèrie del resum. La
   * suma la fa SQLite: la ruta no s'ha de portar les files de tots els dies.
   */
  statsByDay(
    from: string,
    to: string,
  ): {
    day: string;
    count: number;
    errors: number;
    slow: number;
    ms_le_50: number;
    ms_le_100: number;
    ms_le_300: number;
    ms_le_1000: number;
  }[] {
    return db
      .select({
        day: requestStats.day,
        count: sql<number>`sum(${requestStats.count})`,
        errors: sql<number>`sum(${requestStats.errors})`,
        slow: sql<number>`sum(${requestStats.slow_count})`,
        ms_le_50: sql<number>`sum(${requestStats.ms_le_50})`,
        ms_le_100: sql<number>`sum(${requestStats.ms_le_100})`,
        ms_le_300: sql<number>`sum(${requestStats.ms_le_300})`,
        ms_le_1000: sql<number>`sum(${requestStats.ms_le_1000})`,
      })
      .from(requestStats)
      .where(and(gte(requestStats.day, from), lte(requestStats.day, to)))
      .groupBy(requestStats.day)
      .orderBy(requestStats.day)
      .all();
  },

  /**
   * Sumes per ruta del període (`GROUP BY method, route`), de la que més
   * peticions rep a la que menys. Una fila per ruta, no per dia i ruta.
   */
  statsByRoute(
    from: string,
    to: string,
  ): {
    method: string;
    route: string;
    count: number;
    errors: number;
    slow: number;
    total_ms: number;
    max_ms: number;
  }[] {
    return db
      .select({
        method: requestStats.method,
        route: requestStats.route,
        count: sql<number>`sum(${requestStats.count})`,
        errors: sql<number>`sum(${requestStats.errors})`,
        slow: sql<number>`sum(${requestStats.slow_count})`,
        total_ms: sql<number>`sum(${requestStats.total_ms})`,
        max_ms: sql<number>`max(${requestStats.max_ms})`,
      })
      .from(requestStats)
      .where(and(gte(requestStats.day, from), lte(requestStats.day, to)))
      .groupBy(requestStats.method, requestStats.route)
      .orderBy(desc(sql`sum(${requestStats.count})`))
      .all();
  },

  /**
   * Buckets de latència de les rutes de lectura (GET d'API, sense monitoratge ni
   * autenticació) del període. És la base del p95 del panell.
   */
  readingStats(
    from: string,
    to: string,
  ): {
    count: number;
    ms_le_50: number;
    ms_le_100: number;
    ms_le_300: number;
    ms_le_1000: number;
  } {
    const row = db
      .select({
        count: sql<number>`coalesce(sum(${requestStats.count}), 0)`,
        ms_le_50: sql<number>`coalesce(sum(${requestStats.ms_le_50}), 0)`,
        ms_le_100: sql<number>`coalesce(sum(${requestStats.ms_le_100}), 0)`,
        ms_le_300: sql<number>`coalesce(sum(${requestStats.ms_le_300}), 0)`,
        ms_le_1000: sql<number>`coalesce(sum(${requestStats.ms_le_1000}), 0)`,
      })
      .from(requestStats)
      .where(
        and(
          gte(requestStats.day, from),
          lte(requestStats.day, to),
          eq(requestStats.method, "GET"),
          sql`${requestStats.route} NOT LIKE '/api/monitoring%'`,
          sql`${requestStats.route} NOT LIKE '/api/auth%'`,
          sql`${requestStats.route} NOT IN (${sql.join(
            NON_READING_ROUTES.map((route) => sql`${route}`),
            sql`, `,
          )})`,
        ),
      )
      .get();

    return {
      count: row?.count ?? 0,
      ms_le_50: row?.ms_le_50 ?? 0,
      ms_le_100: row?.ms_le_100 ?? 0,
      ms_le_300: row?.ms_le_300 ?? 0,
      ms_le_1000: row?.ms_le_1000 ?? 0,
    };
  },
};
