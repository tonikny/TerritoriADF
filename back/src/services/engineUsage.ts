/**
 * Casos de Leaflet: comptador **en memòria** que s'aboca a `map_engine_daily`
 * al tick de 60 s, en tancar l'aplicació i abans que el resum el llegeixi.
 *
 * Per què no s'escriu a la BD dins de la petició ni hi ha un fre per IP:
 *
 * - Darrere del Nginx del host, i sense `TRUST_PROXY`, `request.ip` és sempre la
 *   IP del proxy. Un fre per IP no protegia res: tots els navegadors compartien
 *   una sola clau i les mostres es perdien en bloc.
 * - La feina per avís és un `Map.set` amb un espai de claus tancat (cinc motius
 *   × els dies del buffer). No pot créixer sense sostre i no obre cap escriptura
 *   per petició.
 * - El preu és el mateix que el de les mètriques: si el procés mor de cop es
 *   perd, com a molt, l'últim minut de comptes. Si la BD falla, el buffer es
 *   conserva per al pròxim intent.
 */
import type { LeafletCaseReason, MonitoringLeafletCase } from "@territoriadf/contracts/monitoring";

import { MonitoringRepository } from "../db/repositories/monitoringRepository.js";
import { logger } from "../utils/logger.js";

const log = logger.child({ module: "monitoring", operation: "engineUsage" });

/** Una fila pendent: el contracte de lectura no porta el dia, la clau sí. */
type PendingLeafletCase = MonitoringLeafletCase & { day: string };

const buffer = new Map<string, PendingLeafletCase>();

/** Sumar un cas. Només memòria: no pot fallar ni tocar el disc. */
export function recordLeafletCase(entry: { day: string; reason: LeafletCaseReason }): void {
  const key = `${entry.day}|${entry.reason}`;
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
export function flushLeafletCases(): void {
  if (buffer.size === 0) {
    return;
  }

  try {
    MonitoringRepository.upsertEngineUsage([...buffer.values()]);
    buffer.clear();
  } catch (err) {
    log.error({ err }, "No s'ha pogut abocar els casos de Leaflet");
  }
}

/** Buidar el buffer sense escriure res (tests i eines). */
export function resetLeafletCases(): void {
  buffer.clear();
}
