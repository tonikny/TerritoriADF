import { randomUUID } from "node:crypto";
import { and, asc, eq, inArray, lt } from "drizzle-orm";

import type {
  OsmPushResult,
  SyncJob,
  SyncJobKind,
  SyncJobProgress,
} from "@territoriadf/contracts/sync";

import { db } from "../index.js";
import { jobs } from "../schema.js";

/**
 * Únic accés a la taula `jobs` (V4-03).
 *
 * Els serveis hi arriben per aquest objecte; ningú no importa `db` ni
 * l'esquema. Les files es desen en `snake_case` i es retornen amb la forma del
 * contracte (`SyncJob`), que és la que veu l'API.
 */

const EMPTY_PROGRESS: SyncJobProgress = {
  total: 0,
  processed: 0,
  synced: 0,
  conflicts: 0,
  errors: 0,
  reviewed: 0,
};

type JobRow = typeof jobs.$inferSelect;

function toJob(row: JobRow): SyncJob {
  return {
    id: row.id,
    kind: row.kind,
    status: row.status,
    adfId: row.adf_id ?? null,
    ids: row.ids ?? null,
    requestedBy: row.requested_by,
    progress: { ...EMPTY_PROGRESS, ...row.progress },
    result: row.result ?? null,
    error: row.error ?? null,
    createdAt: row.created_at,
    startedAt: row.started_at ?? null,
    finishedAt: row.finished_at ?? null,
  };
}

export interface CreateJobValues {
  kind: SyncJobKind;
  requestedBy: string;
  adfId?: number | undefined;
  ids?: string[] | undefined;
  idempotencyKey?: string | undefined;
}

export const JobsRepository = {
  create(values: CreateJobValues): SyncJob {
    const row = db
      .insert(jobs)
      .values({
        id: randomUUID(),
        kind: values.kind,
        status: "queued",
        requested_by: values.requestedBy,
        adf_id: values.adfId ?? null,
        ids: values.ids ?? null,
        idempotency_key: values.idempotencyKey ?? null,
        progress: { ...EMPTY_PROGRESS },
      })
      .returning()
      .all()[0];

    if (!row) {
      throw new Error("No s'ha pogut crear el job");
    }
    return toJob(row);
  },

  findById(id: string): SyncJob | null {
    const row = db.select().from(jobs).where(eq(jobs.id, id)).get();
    return row ? toJob(row) : null;
  },

  findByIdempotencyKey(key: string): SyncJob | null {
    const row = db.select().from(jobs).where(eq(jobs.idempotency_key, key)).get();
    return row ? toJob(row) : null;
  },

  /** El job actiu (cua o en curs) d'un tipus, si n'hi ha. */
  findActive(kind: SyncJobKind): SyncJob | null {
    const row = db
      .select()
      .from(jobs)
      .where(and(eq(jobs.kind, kind), eq(jobs.status, "queued")))
      .get();
    if (row) {
      return toJob(row);
    }
    const running = db
      .select()
      .from(jobs)
      .where(and(eq(jobs.kind, kind), eq(jobs.status, "running")))
      .get();
    return running ? toJob(running) : null;
  },

  /**
   * Agafa el job pendent més antic i el posa en curs. El `WHERE status =
   * 'queued'` de l'`UPDATE` fa que dos workers no puguin agafar el mateix.
   */
  claimNext(kind: SyncJobKind): SyncJob | null {
    for (;;) {
      const next = db
        .select()
        .from(jobs)
        .where(and(eq(jobs.kind, kind), eq(jobs.status, "queued")))
        .orderBy(asc(jobs.created_at), asc(jobs.id))
        .limit(1)
        .get();
      if (!next) {
        return null;
      }

      const claimed = db
        .update(jobs)
        .set({ status: "running", started_at: new Date().toISOString() })
        .where(and(eq(jobs.id, next.id), eq(jobs.status, "queued")))
        .returning()
        .all()[0];
      if (claimed) {
        return toJob(claimed);
      }
      // Un altre worker l'ha agafat: es torna a mirar la cua.
    }
  },

  updateProgress(id: string, progress: SyncJobProgress): void {
    db.update(jobs).set({ progress }).where(eq(jobs.id, id)).run();
  },

  finish(id: string, result: OsmPushResult, progress: SyncJobProgress): SyncJob | null {
    const row = db
      .update(jobs)
      .set({
        status: "done",
        result,
        progress,
        error: null,
        finished_at: new Date().toISOString(),
      })
      .where(eq(jobs.id, id))
      .returning()
      .all()[0];
    return row ? toJob(row) : null;
  },

  fail(id: string, error: string, progress: SyncJobProgress): SyncJob | null {
    const row = db
      .update(jobs)
      .set({
        status: "failed",
        error,
        progress,
        finished_at: new Date().toISOString(),
      })
      .where(eq(jobs.id, id))
      .returning()
      .all()[0];
    return row ? toJob(row) : null;
  },

  /**
   * Retenció: esborra els jobs acabats (`done`/`failed`) anteriors al dia
   * indicat (`YYYY-MM-DD`). `created_at` és `CURRENT_TIMESTAMP` de SQLite
   * (`YYYY-MM-DD HH:MM:SS`), així que la comparació de text amb el prefix del
   * dia deixa fora les files del mateix dia. Els actius no es toquen.
   */
  purgeFinishedBefore(day: string): number {
    return db
      .delete(jobs)
      .where(and(inArray(jobs.status, ["done", "failed"]), lt(jobs.created_at, day)))
      .returning()
      .all().length;
  },

  /**
   * Reconciliació d'arrencada: un job `running` que troba el procés nou és un
   * push interromput per un reinici o una caiguda. Torna a `queued` i el worker
   * el reprèn; el lot es recalcula de la BD, així que el que ja s'havia pujat no
   * es repeteix.
   */
  requeueInterrupted(): number {
    return db
      .update(jobs)
      .set({ status: "queued", started_at: null })
      .where(eq(jobs.status, "running"))
      .returning()
      .all().length;
  },
};
