// Funcions pures de la feature OSM: consulta de pendents i accions de push/pull.
// Les mutacions que hi ha darrere canvien hidrants i estats de sync, així que qui
// les crida ha d'invalidar les consultes afectades (`osmPending` i `hidrants`).
import type {
  OsmDiff,
  OsmDiscardResult,
  OsmPendingResponse,
  OsmPullSyncResult,
  OsmPurgeResult,
} from "@territoriadf/contracts/osm";
import type {
  ActiveSyncJobResponse,
  OsmPushResult,
  SyncJob,
  SyncJobResponse,
} from "@territoriadf/contracts/sync";
import { IDEMPOTENCY_HEADER } from "@territoriadf/contracts/sync";

import { request } from "@/shared/api/client";

export async function getOsmPending(
  adfId: number,
  signal?: AbortSignal,
): Promise<OsmPendingResponse> {
  const data = await request<OsmPendingResponse>("/api/osm/pending", {
    query: { adf: adfId },
    signal,
  });
  return { pending: data.pending ?? [], stats: data.stats ?? null };
}

/** Cada quant es pregunta l'estat del job (V4-03). */
const JOB_POLL_MS = 1000;
/** Si el push és molt llarg, es deixa de mirar: continua al servidor. */
const JOB_TIMEOUT_MS = 10 * 60 * 1000;

function newIdempotencyKey(): string {
  return typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : `push-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

/**
 * Segueix un job de push fins que acaba. El `POST` només encua la feina i
 * retorna `202`; el resultat (pujats, conflictes, errors) surt quan l'estat és
 * `done`. Serveix tant per a un job acabat d'encuar com per a un de reprès.
 */
export async function followOsmPush(
  jobId: string,
  onProgress?: ((job: SyncJob) => void) | undefined,
  signal?: AbortSignal | undefined,
): Promise<OsmPushResult> {
  const deadline = Date.now() + JOB_TIMEOUT_MS;
  for (;;) {
    // Qui tanca el panell deixa de mirar: no hi ha res a pintar ni a avisar.
    signal?.throwIfAborted();
    if (Date.now() > deadline) {
      throw new Error("El push continua al servidor; consulta l'estat més tard");
    }
    const { job } = await request<SyncJobResponse>(`/api/osm/push-jobs/${jobId}`, { signal });
    onProgress?.(job);
    if (job.status === "done") {
      return job.result ?? { synced: 0, conflicts: 0, errors: 0, reviewed: 0, details: [] };
    }
    if (job.status === "failed") {
      throw new Error(job.error ?? "El push a OSM ha fallat");
    }
    await new Promise((resolve) => setTimeout(resolve, JOB_POLL_MS));
  }
}

/**
 * El push que hi ha en curs al servidor, si n'hi ha. Serveix per reprendre'n
 * el seguiment en obrir o recarregar el panell (el job sobreviu a la pàgina).
 */
export async function getActiveOsmPush(signal?: AbortSignal): Promise<SyncJob | null> {
  const { job } = await request<ActiveSyncJobResponse>("/api/osm/push-jobs/active", { signal });
  return job ?? null;
}

export async function pushToOsm(
  ids: string[],
  onProgress?: (job: SyncJob) => void,
): Promise<OsmPushResult> {
  const { job } = await request<SyncJobResponse>("/api/osm/push-selected", {
    method: "POST",
    body: { ids },
    headers: { [IDEMPOTENCY_HEADER]: newIdempotencyKey() },
  });
  return followOsmPush(job.id, onProgress);
}

export function discardOsmChanges(ids: string[]): Promise<OsmDiscardResult> {
  return request<OsmDiscardResult>("/api/osm/discard-selected", {
    method: "POST",
    body: { ids },
  });
}

/** Aplica la versió d'OSM a un hidrant (sobreescriu les dades locals). */
export async function pullHydrantFromOsm(id: string): Promise<void> {
  await request<unknown>("/api/osm/pull-hydrant", { method: "POST", body: { id } });
}

export function purgeMissingFromOsm(adfId: number, ids?: string[]): Promise<OsmPurgeResult> {
  return request<OsmPurgeResult>("/api/osm/missing/purge", {
    method: "POST",
    body: ids && ids.length > 0 ? { adf_id: adfId, ids } : { adf_id: adfId },
  });
}

export async function getOsmDiff(id: string, signal?: AbortSignal): Promise<OsmDiff | null> {
  const data = await request<{ diff: OsmDiff | null }>(`/api/osm/diff/${encodeURIComponent(id)}`, {
    signal,
  });
  return data.diff ?? null;
}

/** Baixa d'OSM els hidrants sincronitzats de l'ADF; els canvis locals es mantenen. */
export function syncAdfFromOsm(
  adfId: number,
  options?: { force?: boolean },
): Promise<OsmPullSyncResult> {
  return request<OsmPullSyncResult>("/api/hidrants/sync", {
    method: "POST",
    query: { adf: adfId },
    body: options?.force ? { force: true } : {},
  });
}
