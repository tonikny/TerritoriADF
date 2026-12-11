/**
 * Estats de sincronització d'un hidrant amb OpenStreetMap.
 *
 * - `SYNCED`: local i OSM coincideixen.
 * - `MISSING_IN_OSM`: existia a OSM i ja no hi és.
 * - `PENDING_CREATE` / `PENDING_UPDATE` / `PENDING_DELETE`: canvi local pendent de push.
 * - `CONFLICT`: local i remot han canviat tots dos.
 * - `ERROR`: la validació o l'API d'OSM ha fallat.
 * - `REVIEW`: es pot pujar, però té warnings (valors no estàndard, majúscules...).
 */
export const SYNC_STATUSES = [
  "SYNCED",
  "MISSING_IN_OSM",
  "PENDING_CREATE",
  "PENDING_UPDATE",
  "PENDING_DELETE",
  "CONFLICT",
  "ERROR",
  "REVIEW",
] as const;

export type SyncStatus = (typeof SYNC_STATUSES)[number];

/** Detall d'un hidrant al resultat d'un push a OSM. */
interface OsmPushDetail {
  id: string;
  osmId: number | null;
  status: "synced" | "conflict" | "error" | "review";
  message?: string;
}

/** Resultat de `POST /api/osm/push-selected` i `POST /api/osm/push-sync`. */
export interface OsmPushResult {
  synced: number;
  conflicts: number;
  errors: number;
  reviewed: number;
  details: OsmPushDetail[];
}

/**
 * Estats d'un job del backend (V4-03): el push d'OSM ja no viu dins de la
 * petició. `queued` i `running` són els estats actius; `done` i `failed` els
 * finals. Un job interromput per un reinici torna a `queued` en arrencar.
 */
export const SYNC_JOB_STATUSES = ["queued", "running", "done", "failed"] as const;

export type SyncJobStatus = (typeof SYNC_JOB_STATUSES)[number];

/** Tipus de feina que pot encuar-se. Avui només hi ha el push d'OSM. */
export const SYNC_JOB_KINDS = ["osm_push"] as const;

export type SyncJobKind = (typeof SYNC_JOB_KINDS)[number];

/** Avanç d'un job: quants hidrants del lot s'han processat i amb quin resultat. */
export interface SyncJobProgress {
  total: number;
  processed: number;
  synced: number;
  conflicts: number;
  errors: number;
  reviewed: number;
}

/** Un job del backend, tal com el retorna l'API (`GET /api/osm/push-jobs/:id`). */
export interface SyncJob {
  id: string;
  kind: SyncJobKind;
  status: SyncJobStatus;
  adfId: number | null;
  ids: string[] | null;
  requestedBy: string;
  progress: SyncJobProgress;
  result: OsmPushResult | null;
  error: string | null;
  createdAt: string;
  startedAt: string | null;
  finishedAt: string | null;
}

/** Resposta de `POST /api/osm/push-sync` i `POST /api/osm/push-selected` (202). */
export interface SyncJobResponse {
  job: SyncJob;
}

/** Resposta de `GET /api/osm/push-jobs/active`: `null` si no n'hi ha cap. */
export interface ActiveSyncJobResponse {
  job: SyncJob | null;
}

/**
 * Capçalera d'idempotència. Un reintent amb la mateixa clau retorna el job
 * anterior en lloc de crear-ne un de nou (V4-03).
 */
export const IDEMPOTENCY_HEADER = "Idempotency-Key";
