import type { BoundaryGeometry } from "@territoriadf/contracts/adfs";

function pointInRing(lat: number, lon: number, ring: number[][]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const current = ring[i];
    const previous = ring[j];
    if (!current || !previous) {
      continue;
    }
    const [xi, yi] = current;
    const [xj, yj] = previous;
    if (xi === undefined || yi === undefined || xj === undefined || yj === undefined) {
      continue;
    }
    if (yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

export function isPointInBoundary(
  lat: number,
  lon: number,
  boundaryGeojson: string | null,
): boolean {
  if (!boundaryGeojson) {
    return true;
  }
  try {
    const geom = (JSON.parse(boundaryGeojson) as { geometry?: BoundaryGeometry }).geometry;
    if (!geom) {
      return true;
    }
    if (geom.type === "Polygon") {
      const ring = geom.coordinates[0];
      return ring ? pointInRing(lat, lon, ring) : true;
    }
    if (geom.type === "MultiPolygon") {
      return geom.coordinates.some((polygon) => {
        const ring = polygon[0];
        return ring ? pointInRing(lat, lon, ring) : false;
      });
    }
  } catch {
    /* ignore parse errors */
  }
  return true;
}
