// Canvis d'un hidrant per a l'historial de revisions (ADR 0032). És pur: rep
// l'estat d'abans i el d'après i retorna els camps que han canviat. No toca la
// BD ni coneix la petició.
import type { AuditChange } from "@territoriadf/contracts/audit";
import {
  osm2Ui,
  type HidrantOsmTags,
  type HidrantServiceTags,
  type HidrantUiFields,
} from "@territoriadf/contracts/hidrants";
import type { SyncStatus } from "@territoriadf/contracts/sync";

/** Camps del formulari que es comparen un a un, en l'ordre en què es mostren. */
const UI_FIELDS: Array<keyof HidrantUiFields> = [
  "position",
  "type",
  "couplings",
  "diameters",
  "pressure",
  "street",
  "num",
  "barri",
  "surveyDate",
];

/** Una foto del hidrant: prou per calcular què ha canviat. */
export interface HidrantSnapshot {
  osm_tags?: HidrantOsmTags | null | undefined;
  service_tags?: HidrantServiceTags | null | undefined;
  /** `null` quan el hidrant encara no existia o ja no existeix. */
  sync_status: SyncStatus | null;
  lat?: number | null | undefined;
  lon?: number | null | undefined;
}

/**
 * L'estat operatiu surt dels tags. Una foto sense tags no té estat: `null` vol
 * dir «abans no hi havia res», no «desconegut» (que sí que és un valor).
 */
function estat(snapshot: HidrantSnapshot, ui: HidrantUiFields): string | null {
  return Object.keys(snapshot.osm_tags ?? {}).length === 0 ? null : ui.estat || null;
}

function coordinates(snapshot: HidrantSnapshot): string | null {
  if (typeof snapshot.lat !== "number" || typeof snapshot.lon !== "number") {
    return null;
  }
  return `${snapshot.lat.toFixed(5)}, ${snapshot.lon.toFixed(5)}`;
}

function observacions(snapshot: HidrantSnapshot): string | null {
  return snapshot.service_tags?.observacions?.trim() || null;
}

/**
 * Compara les dues fotos i retorna només els camps diferents. Un camp buit es
 * desa com a `null`, que és el que la fitxa pinta com un guionet.
 */
export function hidrantRevision(before: HidrantSnapshot, after: HidrantSnapshot): AuditChange[] {
  const beforeUi = osm2Ui(before.osm_tags ?? {});
  const afterUi = osm2Ui(after.osm_tags ?? {});
  const changes: AuditChange[] = [];

  const add = (field: string, from: string | null, to: string | null): void => {
    if (from !== to) {
      changes.push({ field, from, to });
    }
  };

  // Els dos estats primer: és el que mira qui consulta l'historial.
  add("estat", estat(before, beforeUi), estat(after, afterUi));
  add("sync_status", before.sync_status, after.sync_status);
  add("coordinates", coordinates(before), coordinates(after));

  for (const field of UI_FIELDS) {
    add(field, beforeUi[field] || null, afterUi[field] || null);
  }

  add("observacions", observacions(before), observacions(after));

  return changes;
}
