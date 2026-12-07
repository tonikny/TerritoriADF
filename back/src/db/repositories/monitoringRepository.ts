import { and, desc, eq, gte, isNotNull, lt, lte, sql, type SQL } from "drizzle-orm";

import { truncateIp } from "../../utils/privacy.js";

import type {
  AccessEvent,
  AccessEventResult,
  MonitoringEvent,
  MonitoringIssue,
  MonitoringIssueOrigin,
  MonitoringIssueStatus,
  RequestStat,
  UserActivityDay,
} from "@territoriadf/contracts/monitoring";

import { db } from "../index.js";
import {
  accessEvents,
  monitoringEvents,
  monitoringIssues,
  monitoringMeta,
  requestStats,
  userActivityDaily,
} from "../schema.js";

/**
 * Rutes que no entren al p95 de lectura, a més del monitoratge i l'autenticació
 * (filtrats amb `NOT LIKE` a `readingStats`): el SSE i les dues pseudo-rutes dels
 * 404 (`<unmatched>`) i del sostre del buffer (`<other>`), que són bots i no ús
 * de l'API.
 */
const NON_READING_ROUTES = ["/api/tracking/stream", "<unmatched>", "<other>"];

/** Mida per defecte d'una llista del panell (i de la ruta de l'API). */
const DEFAULT_LIMIT = 50;

/** Dades d'una ocurrència d'error que arriba de la captura. */
export interface NewMonitoringIssue {
  fingerprint: string;
  origin: MonitoringIssueOrigin;
  code: string;
  method: string;
  route: string;
  message: string | null;
  top_frame: string | null;
  /** ISO de l'ocurrència. */
  at: string;
}

/** Dates de tall de la retenció (`<`): vegeu `docs/ARCHITECTURE.md` §2.4. */
export interface RetentionOptions {
  /** ISO de l'instant de la passada; es desa a `monitoring_meta`. */
  now: string;
  eventsBefore: string;
  accessBefore: string;
  statsBefore: string;
  activityBefore: string;
  /** Els accessos més vells que això perden la IP sencera i l'agent (ADR 0019). */
  minimizeBefore: string;
}

/**
 * Únic accés a les taules del monitoratge.
 *
 * Els serveis hi arriben per aquest objecte i ningú no importa `db` ni
 * l'esquema (llevat de `src/scripts/`, que és l'excepció deliberada del
 * projecte). La captura decideix **quan** desa (un event complet per
 * fingerprint cada 5 min, cooldown del Telegram); el repositori només sap
 * desar-ho i llegir-ho.
 */
export const MonitoringRepository = {
  /**
   * Apunta una ocurrència: si el fingerprint ja hi és, incrementa `count` i mou
   * `last_seen`; si no, obre la fila amb `count = 1`. Les dues coses van en una
   * transacció perquè dues ocurrències simultànies no es trepitgin.
   *
   * `previous` és la fila **abans** de tocar-la: la captura en necessita el
   * `last_seen` i el `last_alert_at` per decidir si és una reaparició i si toca
   * avisar.
   */
  recordIssue(input: NewMonitoringIssue): {
    issue: MonitoringIssue;
    created: boolean;
    previous: MonitoringIssue | null;
  } {
    return db.transaction((tx) => {
      const existing = tx
        .select()
        .from(monitoringIssues)
        .where(eq(monitoringIssues.fingerprint, input.fingerprint))
        .get() as MonitoringIssue | undefined;

      if (existing) {
        // ADR 0026: `resolved` es reobre —el problema no ho estava—, però
        // `ignored` no: ignorar vol dir «soroll o cas esperat», i un estat que
        // es desfà sol cada dia no estalvia res. Les ocurrències d'un ignorat
        // es veuen per `count > dismissed_count`.
        const reopen = existing.status === "resolved";
        const issue = tx
          .update(monitoringIssues)
          .set({
            count: sql`${monitoringIssues.count} + 1`,
            last_seen: input.at,
            message: input.message,
            top_frame: input.top_frame,
            ...(reopen
              ? {
                  status: "open",
                  resolved_at: null,
                  resolved_by: null,
                  reopened_at: input.at,
                  reopen_count: sql`${monitoringIssues.reopen_count} + 1`,
                }
              : {}),
          })
          .where(eq(monitoringIssues.id, existing.id))
          .returning()
          .get() as MonitoringIssue;

        return { issue, created: false, previous: existing };
      }

      const issue = tx
        .insert(monitoringIssues)
        .values({
          fingerprint: input.fingerprint,
          origin: input.origin,
          code: input.code,
          method: input.method,
          route: input.route,
          message: input.message,
          top_frame: input.top_frame,
          count: 1,
          first_seen: input.at,
          last_seen: input.at,
          status: "open",
        })
        .returning()
        .get() as MonitoringIssue;

      return { issue, created: true, previous: null };
    });
  },

  /** Desa una ocurrència completa (amb `requestId`, pila i context). */
  addEvent(event: MonitoringEvent): void {
    db.insert(monitoringEvents)
      .values({
        id: event.id,
        issue_id: event.issue_id,
        at: event.at,
        request_id: event.request_id,
        user_id: event.user_id,
        status_code: event.status_code,
        stack: event.stack,
        context: event.context,
      })
      .run();
  },

  /** Desa l'hora de l'últim avís de Telegram del fingerprint (cooldown). */
  markIssueAlerted(id: number, at: string): void {
    db.update(monitoringIssues).set({ last_alert_at: at }).where(eq(monitoringIssues.id, id)).run();
  },

  findIssueById(id: number): MonitoringIssue | undefined {
    return db.select().from(monitoringIssues).where(eq(monitoringIssues.id, id)).get() as
      MonitoringIssue | undefined;
  },

  listIssues(options: { status?: MonitoringIssueStatus; limit?: number } = {}): MonitoringIssue[] {
    return db
      .select()
      .from(monitoringIssues)
      .where(options.status ? eq(monitoringIssues.status, options.status) : undefined)
      .orderBy(desc(monitoringIssues.last_seen))
      .limit(options.limit ?? DEFAULT_LIMIT)
      .all() as MonitoringIssue[];
  },

  listIssueEvents(issueId: number, limit: number = DEFAULT_LIMIT): MonitoringEvent[] {
    return db
      .select()
      .from(monitoringEvents)
      .where(eq(monitoringEvents.issue_id, issueId))
      .orderBy(desc(monitoringEvents.at))
      .limit(limit)
      .all() as MonitoringEvent[];
  },

  /** Marca l'estat d'un error; en reobrir-lo s'esborra la resolució anterior. */
  setIssueStatus(
    id: number,
    status: MonitoringIssueStatus,
    options: { at: string; resolvedBy: string | null },
  ): MonitoringIssue | undefined {
    const resolved = status !== "open";
    return db
      .update(monitoringIssues)
      .set({
        status,
        resolved_at: resolved ? options.at : null,
        resolved_by: resolved ? options.resolvedBy : null,
        // Foto del comptador en ignorar: el que arribi després són les «noves»
        // que el panell ensenya i el digest compta (ADR 0026).
        ...(status === "ignored" ? { dismissed_count: sql`${monitoringIssues.count}` } : {}),
      })
      .where(eq(monitoringIssues.id, id))
      .returning()
      .get() as MonitoringIssue | undefined;
  },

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

  /**
   * Fingerprints nous des de `from` i les ocurrències que han sumat. És el que
   * alimenta la regla d'agrupació: a partir de cinc en cinc minuts, un sol avís.
   *
   * Per defecte només compta els del backend: els del navegador tenen la seva
   * regla (`client_errors`) i no han de disparar la dels > 500 de l'API.
   */
  issuesSince(
    from: string,
    origin: MonitoringIssueOrigin = "server",
  ): { total: number; occurrences: number } {
    const row = db
      .select({
        total: sql<number>`count(*)`,
        occurrences: sql<number>`coalesce(sum(${monitoringIssues.count}), 0)`,
      })
      .from(monitoringIssues)
      .where(and(gte(monitoringIssues.first_seen, from), eq(monitoringIssues.origin, origin)))
      .get();

    return { total: row?.total ?? 0, occurrences: row?.occurrences ?? 0 };
  },

  /** Errors resolts o ignorats des de `from`. */
  countIssuesResolvedSince(from: string): number {
    const row = db
      .select({ total: sql<number>`count(*)` })
      .from(monitoringIssues)
      .where(gte(monitoringIssues.resolved_at, from))
      .get();

    return row?.total ?? 0;
  },

  /** Quants errors agrupats hi ha en un estat (o en total). */
  countIssues(status?: MonitoringIssueStatus): number {
    const row = db
      .select({ total: sql<number>`count(*)` })
      .from(monitoringIssues)
      .where(status ? eq(monitoringIssues.status, status) : undefined)
      .get();

    return row?.total ?? 0;
  },

  /**
   * Errors ignorats que han rebut ocurrències des que es van ignorar: el digest
   * els compta a part perquè no desapareguin del tot (ADR 0026).
   */
  countIgnoredWithNews(): number {
    const row = db
      .select({ total: sql<number>`count(*)` })
      .from(monitoringIssues)
      .where(
        and(
          eq(monitoringIssues.status, "ignored"),
          sql`${monitoringIssues.count} > ${monitoringIssues.dismissed_count}`,
        ),
      )
      .get();

    return row?.total ?? 0;
  },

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

  getMeta(key: string): string | null {
    const row = db
      .select({ value: monitoringMeta.value })
      .from(monitoringMeta)
      .where(eq(monitoringMeta.key, key))
      .get();

    return row?.value ?? null;
  },

  setMeta(key: string, value: string): void {
    db.insert(monitoringMeta)
      .values({ key, value })
      .onConflictDoUpdate({ target: monitoringMeta.key, set: { value } })
      .run();
  },

  /**
   * Esborra el que ha caducat. La data de l'última passada es desa a
   * `monitoring_meta` dins de la mateixa transacció, així que la retenció i el
   * seu rastre mai no divergeixen. Els errors agrupats no s'esborren mai.
   */
  applyRetention(options: RetentionOptions): {
    events: number;
    access: number;
    minimized: number;
    stats: number;
    activity: number;
  } {
    return db.transaction((tx) => {
      const events = tx
        .delete(monitoringEvents)
        .where(lt(monitoringEvents.at, options.eventsBefore))
        .run().changes;
      const access = tx
        .delete(accessEvents)
        .where(lt(accessEvents.at, options.accessBefore))
        .run().changes;
      const stats = tx
        .delete(requestStats)
        .where(lt(requestStats.day, options.statsBefore))
        .run().changes;
      const activity = tx
        .delete(userActivityDaily)
        .where(lt(userActivityDaily.day, options.activityBefore))
        .run().changes;

      // Minimització (ADR 0019): la IP sencera només viu 30 dies i l'agent encara
      // menys. Es fa després d'esborrar perquè les files caducades no es toquen
      // dues vegades. La taula no té clau: s'agrupa per IP (totes les files de la
      // mateixa adreça reben el mateix prefix) i la segona passada no hi torna.
      const oldIps = tx
        .selectDistinct({ ip: accessEvents.ip })
        .from(accessEvents)
        .where(and(isNotNull(accessEvents.ip), lt(accessEvents.at, options.minimizeBefore)))
        .all();
      let minimized = 0;
      for (const row of oldIps) {
        if (!row.ip) {
          continue;
        }
        const truncated = truncateIp(row.ip);
        if (truncated === row.ip) {
          continue;
        }
        minimized += tx
          .update(accessEvents)
          .set({ ip: truncated, user_agent: null })
          .where(and(eq(accessEvents.ip, row.ip), lt(accessEvents.at, options.minimizeBefore)))
          .run().changes;
      }
      // Files velles que encara porten agent i no tenen IP (o ja la tenien
      // truncada d'una passada anterior).
      minimized += tx
        .update(accessEvents)
        .set({ user_agent: null })
        .where(and(isNotNull(accessEvents.user_agent), lt(accessEvents.at, options.minimizeBefore)))
        .run().changes;

      tx.insert(monitoringMeta)
        .values({ key: "last_retention_at", value: options.now })
        .onConflictDoUpdate({
          target: monitoringMeta.key,
          set: { value: options.now },
        })
        .run();

      return { events, access, minimized, stats, activity };
    });
  },

  /**
   * Suprimir un usuari esborrat (ADR 0019): les seves traces d'accés i la seva
   * activitat marxen, i els errors es queden sense amo perquè són evidència del
   * sistema i no de la persona. Les files d'accés sense `user_id` (intents
   * fallits amb el seu nom) no s'hi toquen: no són seves.
   */
  purgeUser(userId: string): { access: number; activity: number; events: number } {
    return db.transaction((tx) => {
      const access = tx.delete(accessEvents).where(eq(accessEvents.user_id, userId)).run().changes;
      const activity = tx
        .delete(userActivityDaily)
        .where(eq(userActivityDaily.user_id, userId))
        .run().changes;
      const events = tx
        .update(monitoringEvents)
        .set({ user_id: null })
        .where(eq(monitoringEvents.user_id, userId))
        .run().changes;

      return { access, activity, events };
    });
  },
};
