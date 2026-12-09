/**
 * Avís anònim dels casos de Leaflet: `POST /api/map-engine`.
 *
 * Serveix per decidir el futur de Leaflet amb dades (V4-20): quants navegadors
 * hi cauen i per quin motiu. No hi viatja res de la persona —ni IP, ni usuari,
 * ni cap identificador—: només el motor i el motiu.
 *
 * **Només s'envien els casos de Leaflet, mai els èxits de MapLibre.** Amb el
 * recompte d'èxits, unes dades falses o perdudes podien amagar caigudes i fer
 * treure Leaflet als qui el necessiten. Sense èxits, el pitjor que pot fer un
 * avís fals és fer mantenir Leaflet: la direcció segura. El denominador no cal
 * enviar-lo: `user_activity_daily` ja compta els usuaris actius del dia.
 *
 * Com el reporter d'errors, no bloqueja mai: `sendBeacon` si hi és i `fetch`
 * amb `keepalive` si no, sempre amb el rebuig ignorat.
 */
import type { MapEngineReason } from "@territoriadf/contracts/monitoring";

import type { EngineId } from "./types";

const ENDPOINT = "/api/map-engine";

/** Una sola mostra per combinació i càrrega: recarregar no ha de comptar doble. */
const sent = new Set<string>();

/**
 * Envia el cas de Leaflet sense esperar resposta ni trencar la pàgina. Un motor
 * que no és Leaflet no s'envia: els èxits de MapLibre no formen part de la dada.
 * Els errors fatals i la preferència manual hi entren igualment, perquè acaben
 * amb Leaflet com a motor resolt.
 */
export function reportEngineUsage(engine: EngineId, reason: MapEngineReason): void {
  if (engine !== "leaflet") {
    return;
  }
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
