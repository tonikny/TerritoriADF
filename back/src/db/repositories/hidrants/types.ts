import type { SyncStatus } from "@territoriadf/contracts/sync";
import type {
  HidrantOsmTags,
  HidrantServiceTags,
  HidrantSyncConflict,
  HidrantSyncError,
} from "@territoriadf/contracts/hidrants";

/** Detall d'un 409 d'OSM sense la discriminant: la posa `markConflict`. */
export type ConflictDetails = Omit<HidrantSyncConflict, "kind">;

export function nowISO(): string {
  return new Date().toISOString();
}

export interface HidrantData {
  id: string;
  osm_id?: number | null;
  osm_version?: number | null;
  adf_id: number | null;
  lat: number;
  lon: number;
  osm_tags?: HidrantOsmTags | null;
  /** Informació de servei: la llegeix qualsevol ADF (ADR 0005). */
  service_tags?: HidrantServiceTags | null;
  /** Reservat: només l'ADF propietària (ADR 0005). Avui sempre `{}`. */
  private_tags?: Record<string, unknown> | null;
  /** La columna és `NOT NULL DEFAULT 'SYNCED'`: mai no pot ser `null`. */
  sync_status: SyncStatus;
  sync_error?: HidrantSyncError | null;
  synced_at?: string | null;
  remote_lat?: number | null;
  remote_lon?: number | null;
  remote_osm_tags?: HidrantOsmTags | null;
  created_at?: string | null;
  updated_at?: string | null;
}

/** Fila de `GET /api/osm/pending`: la consulta ja filtra els `SYNCED`. */
export type PendingHidrantData = Omit<HidrantData, "sync_status"> & {
  sync_status: Exclude<SyncStatus, "SYNCED">;
  street: string;
  num: string;
};

/** Camp absent i camp `undefined` volen dir el mateix: no tocar-lo. */
export type HidrantPatch = { [K in keyof HidrantData]?: HidrantData[K] | undefined };
