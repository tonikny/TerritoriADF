// Ruta per carretera entre la posició pròpia i el destí seleccionat. Viu a
// `features/map-view` i no a `map/`: demana dades a l'API i la capa de mapa no
// pot dependre de `shared/` (fronteres de `eslint.config.mjs`). Passa pel client
// compartit, així que comparteix `ApiError` (amb `status` i `requestId`) i el
// mateix tractament de l'`AbortSignal`.
import { useEffect, useRef, useState } from "react";
import { toast } from "react-toastify";

import { boundsFromCoordinates, distanceMeters } from "@/map/core/geometry";
import type { GeoBounds, LatLon } from "@/map/core/types";
import { apiErrorMessage } from "@/shared/api/client";
import { logError } from "@/utils/log";

import { getRoute } from "./api";

export type RouteData = {
  coordinates: [number, number][];
  bounds: GeoBounds;
  destKey: string;
  distanceKm: number;
  durationMin: number;
};

const REFETCH_METERS = 20;

export function useRoute({
  enabled,
  from,
  to,
}: {
  enabled: boolean;
  from: LatLon | null;
  to: LatLon | null;
}): RouteData | null {
  const [route, setRoute] = useState<RouteData | null>(null);
  const lastFetchPosition = useRef<LatLon | null>(null);
  const lastDestination = useRef<string>("");

  const fromLat = from?.lat ?? null;
  const fromLon = from?.lon ?? null;
  const toLat = to?.lat ?? null;
  const toLon = to?.lon ?? null;

  useEffect(() => {
    if (!enabled || fromLat === null || fromLon === null || toLat === null || toLon === null) {
      lastFetchPosition.current = null;
      lastDestination.current = "";
      // eslint-disable-next-line react-hooks/set-state-in-effect -- sincronitza amb una font externa (ruta desactivada)
      setRoute(null);
      return;
    }

    const destination = `${toLat},${toLon}`;
    const nextFrom = { lat: fromLat, lon: fromLon };

    // S'ha de desar abans de decidir si es demana: comparar-ho després faria que
    // canviar de destí sense moure's no tornés a demanar mai la ruta.
    const destinationChanged = lastDestination.current !== destination;
    if (destinationChanged) {
      lastDestination.current = destination;
      setRoute(null);
    }

    const shouldFetch =
      !lastFetchPosition.current ||
      destinationChanged ||
      distanceMeters(lastFetchPosition.current, nextFrom) > REFETCH_METERS;

    if (!shouldFetch) {
      return;
    }

    let cancelled = false;
    const controller = new AbortController();

    getRoute({ from: nextFrom, to: { lat: toLat, lon: toLon }, signal: controller.signal })
      .then((data) => {
        if (cancelled) {
          return;
        }
        const path = data.paths?.[0];
        if (!path) {
          if (data.error) {
            throw new Error(data.error);
          }
          return;
        }
        const coordinates = path.points.coordinates;
        const bounds = boundsFromCoordinates(coordinates);
        if (!bounds) {
          return;
        }
        setRoute({
          coordinates,
          bounds,
          destKey: destination,
          distanceKm: path.distance / 1000,
          durationMin: path.time / 60000,
        });
        lastFetchPosition.current = nextFrom;
        lastDestination.current = destination;
      })
      .catch((error: unknown) => {
        if (cancelled) {
          return;
        }
        logError("Error carregant ruta", error);
        toast.error(apiErrorMessage(error, "No s’ha pogut calcular la ruta."));
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [enabled, fromLat, fromLon, toLat, toLon]);

  return route;
}
