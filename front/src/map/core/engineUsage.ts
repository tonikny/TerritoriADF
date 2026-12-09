/**
 * Avís anònim del motor de mapa que s'ha resolt: `POST /api/map-engine`.
 *
 * Serveix per decidir el futur de Leaflet amb dades (V4-20): quants navegadors
 * acaben a MapLibre, quants cauen a Leaflet i per quin motiu. No hi viatja res
 * de la persona —ni IP, ni usuari, ni cap identificador—: només el motor i el
 * motiu, una vegada per càrrega de pàgina.
 *
 * Com el reporter d'errors, no bloqueja mai: `sendBeacon` si hi és i `fetch`
 * amb `keepalive` si no, sempre amb el rebuig ignorat.
 */
import type { MapEngineReason } from "@territoriadf/contracts/monitoring";

import type { EngineId } from "./types";

const ENDPOINT = "/api/map-engine";

/** Una sola mostra per combinació i càrrega: recarregar no ha de comptar doble. */
const sent = new Set<string>();

/** Envia la resolució del motor sense esperar resposta ni trencar la pàgina. */
export function reportEngineUsage(engine: EngineId, reason: MapEngineReason): void {
  const key = `${engine}|${reason}`;
  if (sent.has(key)) {
    return;
  }
  sent.add(key);

  const body = JSON.stringify({ engine, reason });

  try {
    if (typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function") {
      navigator.sendBeacon(ENDPOINT, new Blob([body], { type: "application/json" }));
      return;
    }
    void fetch(ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
      keepalive: true,
    }).catch(() => {});
  } catch {
    // Informar del motor no pot ser un error nou.
  }
}
