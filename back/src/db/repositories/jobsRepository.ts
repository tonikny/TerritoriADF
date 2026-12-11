import { randomUUID } from "node:crypto";
import { and, asc, eq, inArray, lt, sql } from "drizzle-orm";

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
      .where(and(eq(jobs.kind, kind), inArray(jobs.status, ["queued", "running"])))
      .get();
    return row ? toJob(row) : null;
  },

  /**
   * Agafa el job pendent més antic i el posa en curs. El `WHERE status =
   * 'queued'` de l'`UPDATE` és la garantia que no es fa servir dues vegades,
   * encara que dos processos mirin la mateixa cua.
   */
  claimNext(kind: SyncJobKind): SyncJob | null {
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

    const now = new Date().toISOString();
    const claimed = db
      .update(jobs)
      .set({ status: "running", started_at: now, heartbeat_at: now })
      .where(and(eq(jobs.id, next.id), eq(jobs.status, "queued")))
      .returning()
      .all()[0];
    return claimed ? toJob(claimed) : null;
  },

  /** Progrés nou; també és un senyal de vida del worker. */
  updateProgress(id: string, progress: SyncJobProgress): void {
    db.update(jobs)
      .set({ progress, heartbeat_at: new Date().toISOString() })
      .where(eq(jobs.id, id))
      .run();
  },

  /**
   * Senyal de vida sense canviar el progrés: entre dos hidrants hi pot haver
   * una crida llarga a OSM, i el job no ha de semblar abandonat.
   */
  touch(id: string): void {
    db.update(jobs).set({ heartbeat_at: new Date().toISOString() }).where(eq(jobs.id, id)).run();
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
   * Retenció: esborra els jobs acabats (`done`/`failed`)
   * abans del dia indicat (`YYYY-MM-DD`). Es mira `finished_at` i no `created_at`
   * perquè un job que va esperar dies a la cua i acaba avui ha de durar encara
   * els 30 dies de la seva acabat. `finished_at` és ISO, així que la comparació
   * de text amb el prefix del dia deixa fora les files del mateix dia. Els
   * actius no es toquen.
   */
  purgeFinishedBefore(day: string): number {
    return db
      .delete(jobs)
      .where(and(inArray(jobs.status, ["done", "failed"]), lt(jobs.finished_at, day)))
      .returning()
      .all().length;
  },

  /**
   * Reconciliació d'arrencada: un job `running` sense senyal de vida des de
   * `staleBefore` (ISO) és d'un procés que s'ha mort. Torna a `queued` i el
   * worker el reprèn; el lot es recalcula de la BD, així que el que ja s'havia
   * pujat no es repeteix.
   *
   * El llindar és el que fa segur compartir la BD: un segon procés que arrenca
   * no es queda la feina d'un worker viu, perquè aquest refresca
   * `heartbeat_at`. Els jobs anteriors a la columna no en tenen, i per això es
   * mira `started_at` com a alternativa.
   */
  requeueInterrupted(kind: SyncJobKind, staleBefore: string): number {
    return db
      .update(jobs)
      .set({ status: "queued", started_at: null, heartbeat_at: null })
      .where(
        and(
          eq(jobs.kind, kind),
          eq(jobs.status, "running"),
          sql`COALESCE(${jobs.heartbeat_at}, ${jobs.started_at}) < ${staleBefore}`,
        ),
      )
      .returning()
      .all().length;
  },
};
