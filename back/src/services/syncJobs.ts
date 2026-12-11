import type { SyncJob, SyncJobProgress } from "@territoriadf/contracts/sync";

import { JobsRepository } from "../db/repositories/jobsRepository.js";
import { ConflictError } from "../errors.js";
import { logger } from "../utils/logger.js";
import { pushSyncToOSM } from "./osmPushSync.js";

/**
 * Cua i worker del push d'OSM (V4-03, ADR 0020).
 *
 * Un sol worker dins del procés: agafa el job pendent més antic i el fa fins al
 * final. El push d'OSM és seqüencial per naturalesa (un changeset, un hidrant
 * darrere l'altre), així que dues feines alhora només duplicarien changesets i
 * conflictes.
 *
 * La feina viu a la BD (`jobs`): el client rep un `202` amb el `jobId` i en
 * consulta el progrés. Si el procés cau, en arrencar el job torna a `queued` i
 * es reprèn des del que la BD diu que encara és pendent.
 */

const log = logger.child({ module: "osm", operation: "pushJobs" });

/** Senyal de vida del worker mentre el job dura. */
const HEARTBEAT_MS = 30_000;
/**
 * Un job `running` sense senyal de vida en aquest temps és d'un procés mort.
 * És el marge que permet compartir la BD: arrencar un segon procés no es queda
 * la feina d'un worker viu, i un push interromput es reprèn en cinc minuts.
 */
const LEASE_MS = 5 * 60_000;

let running = false;

/**
 * Encua un push. Retorna el job existent si arriba la mateixa
 * `Idempotency-Key` amb la mateixa petició; si la clau ja s'ha fet servir per a
 * una altra cosa, o si ja hi ha un push actiu, respon `409` en lloc de
 * duplicar la feina o tornar un resultat que no és el que es demana.
 */
export function enqueueOsmPush(params: {
  requestedBy: string;
  adfId?: number | undefined;
  ids?: string[] | undefined;
  idempotencyKey?: string | undefined;
}): { job: SyncJob; reused: boolean } {
  if (params.idempotencyKey) {
    const existing = JobsRepository.findByIdempotencyKey(params.idempotencyKey);
    if (existing) {
      if (!sameRequest(existing, params)) {
        throw new ConflictError(
          "Aquesta Idempotency-Key ja s'ha fet servir per a una altra petició. Fes servir una clau nova.",
        );
      }
      return { job: existing, reused: true };
    }
  }

  const active = JobsRepository.findActive("osm_push");
  if (active) {
    throw new ConflictError(
      `Ja hi ha un push a OSM en curs (${active.id}). Espera que acabi abans de llançar-ne un altre.`,
    );
  }

  const job = JobsRepository.create({
    kind: "osm_push",
    requestedBy: params.requestedBy,
    adfId: params.adfId,
    ids: params.ids,
    idempotencyKey: params.idempotencyKey,
  });
  startWorker();
  return { job, reused: false };
}

/**
 * Una clau d'idempotència només reutilitza el job si la petició és la mateixa:
 * mateix autor, mateixa ADF i mateixos hidrants (l'ordre no compta).
 */
function sameRequest(
  job: SyncJob,
  params: { requestedBy: string; adfId?: number | undefined; ids?: string[] | undefined },
): boolean {
  if (job.requestedBy !== params.requestedBy || job.adfId !== (params.adfId ?? null)) {
    return false;
  }
  const previous = (job.ids ?? []).slice().sort().join(",");
  const next = (params.ids ?? []).slice().sort().join(",");
  return previous === next;
}

/**
 * Arrencada del servei: els jobs `running` d'abans d'un reinici tornen a la
 * cua i es reprenen. Només es toquen els que no tenen senyal de vida recent:
 * amb dos processos sobre la mateixa BD, el que arrenca no es queda el push de
 * l'altre.
 */
export function resumeSyncJobs(): void {
  const staleBefore = new Date(Date.now() - LEASE_MS).toISOString();
  const requeued = JobsRepository.requeueInterrupted("osm_push", staleBefore);
  if (requeued > 0) {
    log.warn({ count: requeued }, "Push d'OSM interromput sense senyal de vida: es reprèn");
  }
  startWorker();
}

/** Arrenca el bucle sense bloquejar qui crida ni deixar una promesa solta. */
function startWorker(): void {
  void runSyncJobs().catch((err: unknown) => {
    log.error({ err }, "El worker del push no ha pogut arrencar");
  });
}

/** Bucle del worker. Només n'hi ha un alhora dins del procés. */
async function runSyncJobs(): Promise<void> {
  if (running) {
    return;
  }
  running = true;
  try {
    for (;;) {
      const job = JobsRepository.claimNext("osm_push");
      if (!job) {
        return;
      }
      await executeOsmJob(job);
    }
  } finally {
    running = false;
  }
}

async function executeOsmJob(job: SyncJob): Promise<void> {
  const jobLog = log.child({ jobId: job.id, adfId: job.adfId, ids: job.ids?.length });
  let progress = job.progress;
  jobLog.info("Push d'OSM en curs");

  // Senyal de vida: entre dos hidrants hi pot haver una crida llarga a OSM.
  // El temporitzador no ha de mantindre el procés obert en tancar-lo.
  const heartbeat = setInterval(() => {
    try {
      JobsRepository.touch(job.id);
    } catch {
      // Sense BD no hi ha res a fer-hi: el resultat final ho dirà.
    }
  }, HEARTBEAT_MS);
  heartbeat.unref();

  try {
    const result = await pushSyncToOSM({
      adfId: job.adfId ?? undefined,
      ids: job.ids ?? undefined,
      onProgress: (next: SyncJobProgress) => {
        progress = next;
        try {
          JobsRepository.updateProgress(job.id, next);
        } catch {
          // Progrés best-effort: el resultat final es desa igualment si es pot.
        }
      },
    });
    // Si la BD s'ha tancat durant l'aturada, no hi ha res a desar: el job
    // queda `running` i el pròxim arrencament el reprèn.
    finishQuietly(() => JobsRepository.finish(job.id, result, progress));
    jobLog.info(
      {
        synced: result.synced,
        conflicts: result.conflicts,
        errors: result.errors,
        reviewed: result.reviewed,
      },
      "Push d'OSM completat",
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    finishQuietly(() => JobsRepository.fail(job.id, message, progress));
    jobLog.error({ err }, "Push d'OSM fallit");
  } finally {
    clearInterval(heartbeat);
  }
}

function finishQuietly(update: () => unknown): void {
  try {
    update();
  } catch (err) {
    log.error({ err }, "No s'ha pogut desar l'estat final del job");
  }
}
