/**
 * Ús dels motors de mapa: comptador **en memòria** que s'aboca a
 * `map_engine_daily` cada 60 s i a l'aturada. Només hi arriben els casos en què
 * el navegador ha resolt **Leaflet** (sense WebGL2, fallback de sessió, error
 * fatal o preferència manual): el client no envia els èxits de MapLibre.
 *
 * Per què no s'escriu a la BD dins de la petició ni hi ha un fre per IP:
 *
 * - Darrere del Nginx del host, i sense `TRUST_PROXY`, `request.ip` és sempre la
 *   IP del proxy. Un fre per IP (30/min) no protegia res: descartava **gairebé
 *   totes** les mostres de la instal·lació, perquè tots els navegadors
 *   compartien una sola clau. La dada ha de comptar càrregues de pàgina, no
 *   peticions d'una adreça.
 * - La feina per avís és un `Map.set` amb un espai de claus tancat: dos motors ×
 *   sis motius × els dies del buffer. No pot créixer sense sostre i no obre cap
 *   escriptura per petició, així que no cal limitar-lo per protegir el disc.
 * - El preu és el mateix que el de les mètriques: si el procés mor de cop es
 *   perd, com a molt, l'últim minut de comptes. L'error d'escriptura no es perd:
 *   el buffer es conserva per al pròxim intent.
 */
import type {
  MapEngineId,
  MapEngineReason,
  MonitoringEngineUsage,
} from "@territoriadf/contracts/monitoring";

import { MonitoringRepository } from "../db/repositories/monitoringRepository.js";
import { logger } from "../utils/logger.js";

const log = logger.child({ module: "monitoring", operation: "engineUsage" });

/** Una fila pendent: el contracte de lectura no porta el dia, la clau sí. */
type PendingEngineUsage = MonitoringEngineUsage & { day: string };

const buffer = new Map<string, PendingEngineUsage>();

/** Sumar una resolució. Només memòria: no pot fallar ni tocar el disc. */
export function recordEngineUsage(entry: {
  day: string;
  engine: MapEngineId;
  reason: MapEngineReason;
}): void {
  const key = `${entry.day}|${entry.engine}|${entry.reason}`;
  const current = buffer.get(key);
  if (current) {
    current.count += 1;
    return;
  }
  buffer.set(key, { ...entry, count: 1 });
}

/**
 * Abocar el buffer a la BD. **Síncron** i sense duplicar: si ha anat bé, el
 * buffer queda buit. Si la BD falla, es conserva per al pròxim intent.
 */
export function flushEngineUsage(): void {
  if (buffer.size === 0) {
    return;
  }

  try {
    MonitoringRepository.upsertEngineUsage([...buffer.values()]);
    buffer.clear();
  } catch (err) {
    log.error({ err }, "No s'ha pogut abocar l'ús dels motors de mapa");
  }
}

/** Buidar el buffer sense escriure res (tests i eines). */
export function resetEngineUsage(): void {
  buffer.clear();
}

/** Files esperant a l'abocament: només per als tests. */
export function engineUsagePending(): PendingEngineUsage[] {
  return [...buffer.values()];
}
