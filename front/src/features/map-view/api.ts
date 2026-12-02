// Crides a l'API del domini del mapa. Passen pel client compartit, així que
// comparteixen `ApiError` (amb `status`, `code` i `requestId`) i l'`AbortSignal`.
import type { LatLon } from "@/map/core/types";
import { request } from "@/shared/api/client";

/** Resposta de GraphHopper amb els punts descodificats (`points_encoded=false`). */
export type RouteResponse = {
  paths?: Array<{
    points: { coordinates: [number, number][] };
    distance: number;
    time: number;
  }>;
  error?: string;
};

/** Ruta en cotxe entre dos punts (`GET /api/route`). */
export function getRoute({
  from,
  to,
  signal,
}: {
  from: LatLon;
  to: LatLon;
  signal?: AbortSignal | undefined;
}): Promise<RouteResponse> {
  return request<RouteResponse>("/api/route", {
    query: { from: `${from.lat},${from.lon}`, to: `${to.lat},${to.lon}` },
    signal,
  });
}
