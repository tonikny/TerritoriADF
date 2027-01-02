/** Mode de visibilitat dels títols d'una capa de nodes. */
export type TitolMode = "none" | "always" | "hover";

/**
 * Llindars de zoom del mapa, en convenció Leaflet (món = 256·2^z). Tots els
 * llocs que trien un zoom o decideixen què es veu segons el zoom surten d'aquí.
 */
export const ZOOM_THRESHOLDS = {
  /** Zoom per centrar una ADF que només té centre definit. */
  adfCenter: 14,
  /** Zoom a partir del qual els títols de les capes surten tots alhora. */
  titols: 14,
  /** Zoom per centrar una selecció des de llistes i el seguiment. */
  focus: 15,
  /** Zoom per centrar un node seleccionat o la posició pròpia. */
  node: 17,
} as const;

/**
 * Amb la casella activa, els títols surten tots a partir del llindar de zoom i
 * només en passar el ratolí per sobre del marcador per sota.
 */
export function titolMode(enabled: boolean, zoom: number): TitolMode {
  if (!enabled) {
    return "none";
  }
  return zoom >= ZOOM_THRESHOLDS.titols ? "always" : "hover";
}
