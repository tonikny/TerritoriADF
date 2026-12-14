// Rumb i distància entre dos punts del mapa (lògica pura, sense motor).
//
// És la xifra que porta l'etiqueta de la línia de mesura: quant hi ha del punt
// propi fins al punt marcat i cap a on queda.
import { distanceMeters } from "./geometry";
import type { LatLon } from "./types";

const DEG_TO_RAD = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;

/**
 * Rumb inicial en graus des de `from` fins a `to`: 0 = nord, 90 = est, 180 =
 * sud, 270 = oest. És el rumb geogràfic (sobre el nord vertader), que és el que
 * dona un compàs de mapa; la declinació magnètica no s'hi aplica.
 */
export function bearingDegrees(from: LatLon, to: LatLon): number {
  const lat1 = from.lat * DEG_TO_RAD;
  const lat2 = to.lat * DEG_TO_RAD;
  const dLon = (to.lon - from.lon) * DEG_TO_RAD;
  const y = Math.sin(dLon) * Math.cos(lat2);
  const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLon);
  const degrees = Math.atan2(y, x) * RAD_TO_DEG;
  return (degrees + 360) % 360;
}

/** Metres enters fins a 1 km; a partir d'aquí, quilòmetres amb un decimal. */
export function formatDistance(meters: number): string {
  if (meters < 1000) {
    return `${Math.round(meters)} m`;
  }
  return `${(meters / 1000).toFixed(1).replace(".", ",")} km`;
}

/** Text de la línia: «812 m · 47°». Els 360° es tornen a mostrar com a 0°. */
export function bearingLabel(from: LatLon, to: LatLon): string {
  const degrees = Math.round(bearingDegrees(from, to)) % 360;
  return `${formatDistance(distanceMeters(from, to))} · ${degrees}°`;
}
