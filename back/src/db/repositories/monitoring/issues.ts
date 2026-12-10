import { and, desc, eq, gte, sql } from "drizzle-orm";

import type {
  MonitoringIssue,
  MonitoringIssueOrigin,
  MonitoringIssueStatus,
} from "@territoriadf/contracts/monitoring";

import { db } from "../../index.js";
import { monitoringIssues } from "../../schema.js";
import { DEFAULT_LIMIT } from "./shared.js";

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

/** Errors agrupats: obrir, agrupar, llistar i canviar-ne l'estat. */
export const issuesRepository = {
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

  /** Desa l'hora de l'últim avís de Telegram del fingerprint (cooldown). */
  markIssueAlerted(id: number, at: string): void {
    db.update(monitoringIssues).set({ last_alert_at: at }).where(eq(monitoringIssues.id, id)).run();
  },

  /** Una fila pel seu fingerprint; els serveis que agrupen per clau el fan servir. */
  findIssueByFingerprint(fingerprint: string): MonitoringIssue | undefined {
    return db
      .select()
      .from(monitoringIssues)
      .where(eq(monitoringIssues.fingerprint, fingerprint))
      .get() as MonitoringIssue | undefined;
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
};
