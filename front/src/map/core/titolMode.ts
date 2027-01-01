/** Mode de visibilitat dels títols d'una capa de nodes. */
export type TitolMode = "none" | "always" | "hover";

/** Zoom mínim (convenció Leaflet) per ensenyar tots els títols alhora. */
export const TITOL_ZOOM_THRESHOLD = 14;

/**
 * Amb la casella activa, els títols surten tots a partir del llindar de zoom i
 * només en passar el ratolí per sobre del marcador per sota.
 */
export function titolMode(enabled: boolean, zoom: number): TitolMode {
  if (!enabled) {
    return "none";
  }
  return zoom >= TITOL_ZOOM_THRESHOLD ? "always" : "hover";
}
