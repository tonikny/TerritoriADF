import type {
  PuntInteres,
  PuntInteresCreate,
  PuntInteresFeature,
  PuntInteresTipus,
  PuntInteresUpdate,
} from "@territoriadf/contracts/puntsInteres";

import { request } from "@/shared/api/client";

/** Converteix la fila de l'API a Feature GeoJSON per a la capa del mapa. */
export function toPuntInteresFeature(punt: PuntInteres): PuntInteresFeature {
  return {
    type: "Feature",
    id: punt.id,
    geometry: { type: "Point", coordinates: [punt.lon, punt.lat] },
    properties: punt,
  };
}

export async function getPuntsInteres(
  adfId: number,
  tipus?: PuntInteresTipus | undefined,
  signal?: AbortSignal,
): Promise<PuntInteres[]> {
  return request<PuntInteres[]>("/api/punts-interes", {
    query: { adf: adfId, tipus },
    signal,
  });
}

export function getPuntInteres(id: string, signal?: AbortSignal): Promise<PuntInteres> {
  return request<PuntInteres>(`/api/punts-interes/${encodeURIComponent(id)}`, { signal });
}

export function createPuntInteres(adfId: number, input: PuntInteresCreate): Promise<PuntInteres> {
  return request<PuntInteres>("/api/punts-interes", {
    method: "POST",
    query: { adf: adfId },
    body: input,
  });
}

export function updatePuntInteres(
  id: string,
  adfId: number,
  input: PuntInteresUpdate,
): Promise<PuntInteres> {
  return request<PuntInteres>(`/api/punts-interes/${encodeURIComponent(id)}`, {
    method: "PATCH",
    query: { adf: adfId },
    body: input,
  });
}

export function deletePuntInteres(id: string, adfId: number): Promise<void> {
  return request<void>(`/api/punts-interes/${encodeURIComponent(id)}`, {
    method: "DELETE",
    query: { adf: adfId },
  });
}
