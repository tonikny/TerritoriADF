const TERRAIN_TILE_PREFIX = "/tiles/icgc-terrain/";

/**
 * Fora de Catalunya el servei de terreny retorna `404` en lloc d'una tessel·la
 * buida: el relleu simplement no hi és i no és cap error del mapa.
 */
export function isMissingTerrainTile(error: unknown): boolean {
  if (typeof error !== "object" || error === null) {
    return false;
  }
  const { url, status } = error as { url?: unknown; status?: unknown };
  return typeof url === "string" && url.includes(TERRAIN_TILE_PREFIX) && status === 404;
}
