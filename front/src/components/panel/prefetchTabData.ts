import type { QueryClient } from "@tanstack/react-query";

import { getOsmPending } from "@/features/osm/api";
import { getTrackingStatus } from "@/features/tracking/api";
import { getUsers } from "@/features/users/api";
import { queryKeys } from "@/shared/query/keys";

/**
 * Demana en segon pla les dades que una pestanya necessita en obrir-se.
 *
 * Cada consulta replica la que fa el hook de la pestanya (mateixa clau i mateixa
 * funció): si ja hi ha una entrada fresca, `prefetchQuery` no fa res, i si
 * l'usuari prem la pestanya abans que li toqui, reaprofita la petició en curs.
 * Només es demana el que aquell usuari veurà: la llista d'usuaris si pot
 * gestionar-los, els pendents d'OSM si pot sincronitzar i l'estat d'OwnTracks
 * amb sessió. Les consultes de Telegram queden fora a posta: només es fan amb
 * el panell obert i visible i es refan sempre, així que precarregar-les no
 * estalvia res.
 */
export function prefetchTabData({
  queryClient,
  viewer,
  role,
  canSyncOsm,
  adfId,
}: {
  queryClient: QueryClient;
  /** `viewerKey(user)`; `null` sense sessió. */
  viewer: string | null;
  role: string | null;
  canSyncOsm: boolean;
  adfId: number | null;
}) {
  const jobs: (() => Promise<unknown>)[] = [];

  if (viewer !== null) {
    jobs.push(() =>
      queryClient.prefetchQuery({
        queryKey: queryKeys.trackingStatus(viewer),
        queryFn: ({ signal }) => getTrackingStatus(signal),
      }),
    );
    if (role === "admin" || role === "coordinador") {
      jobs.push(() =>
        queryClient.prefetchQuery({
          queryKey: queryKeys.users(viewer),
          queryFn: ({ signal }) => getUsers(signal),
        }),
      );
    }
    if (canSyncOsm && adfId !== null) {
      jobs.push(() =>
        queryClient.prefetchQuery({
          queryKey: queryKeys.osmPending(adfId, viewer),
          queryFn: ({ signal }) => getOsmPending(adfId, signal),
        }),
      );
    }
  }

  if (jobs.length === 0) {
    return;
  }

  const run = () => {
    // Un error de precàrrega no és res: la pestanya el tornarà a demanar en obrir-se.
    for (const job of jobs) {
      void job().catch(() => {});
    }
  };

  if (typeof window.requestIdleCallback === "function") {
    window.requestIdleCallback(run, { timeout: 2000 });
  } else {
    window.setTimeout(run, 1000);
  }
}
