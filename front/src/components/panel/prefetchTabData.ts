import type { QueryClient } from "@tanstack/react-query";

import { getOsmPending } from "@/features/osm/api";
import { getTrackingStatus } from "@/features/tracking/api";
import { getUsers } from "@/features/users/api";
import { queryKeys } from "@/shared/query/keys";
import { logError } from "@/utils/log";

/**
 * Demana en segon pla les dades que una pestanya necessita en obrir-se.
 *
 * Cada consulta replica la que fa el hook de la pestanya (mateixa clau i mateixa
 * funció): si ja hi ha una entrada fresca, no fa cap petició, i si l'usuari prem
 * la pestanya abans que li toqui, reaprofita la petició en curs.
 * Només es demana el que aquell usuari veurà: la llista d'usuaris si pot
 * gestionar-los, els pendents d'OSM si pot sincronitzar i l'estat d'OwnTracks
 * amb sessió. Les consultes de Telegram queden fora a posta: només es fan amb
 * el panell obert i visible i es refan sempre, així que precarregar-les no
 * estalvia res.
 *
 * `signal` és el cicle de vida de qui programa la precàrrega: en avortar-se
 * (desmuntar el panell, tancar la sessió o canviar d'ADF) s'anul·la el temps
 * ociós pendent i no es llança cap consulta més, de manera que no queden
 * peticions amb les claus antigues.
 */
export function prefetchTabData({
  queryClient,
  viewer,
  role,
  canSyncOsm,
  adfId,
  signal,
}: {
  queryClient: QueryClient;
  /** `viewerKey(user)`; `null` sense sessió. */
  viewer: string | null;
  role: string | null;
  canSyncOsm: boolean;
  adfId: number | null;
  signal?: AbortSignal;
}) {
  const jobs: (() => Promise<unknown>)[] = [];

  if (viewer !== null) {
    jobs.push(() =>
      // `fetchQuery` en lloc de `prefetchQuery`, que s'empassa els errors: així el
      // `catch` de sota en pot deixar rastre (vegeu el comentari de `run`).
      queryClient.fetchQuery({
        queryKey: queryKeys.trackingStatus(viewer),
        queryFn: ({ signal: querySignal }) => getTrackingStatus(querySignal),
      }),
    );
    if (role === "admin" || role === "coordinador") {
      jobs.push(() =>
        queryClient.fetchQuery({
          queryKey: queryKeys.users(viewer),
          queryFn: ({ signal: querySignal }) => getUsers(querySignal),
        }),
      );
    }
    if (canSyncOsm && adfId !== null) {
      jobs.push(() =>
        queryClient.fetchQuery({
          queryKey: queryKeys.osmPending(adfId, viewer),
          queryFn: ({ signal: querySignal }) => getOsmPending(adfId, querySignal),
        }),
      );
    }
  }

  if (jobs.length === 0 || signal?.aborted) {
    return;
  }

  const run = () => {
    for (const job of jobs) {
      if (signal?.aborted) {
        return;
      }
      // Un error de precàrrega no és res per a l'usuari —la pestanya ho tornarà a
      // demanar en obrir-se i en mostrarà l'estat—, però no s'amaga: un 401 per
      // sessió caducada ha de deixar rastre.
      void job().catch((error: unknown) => {
        if (signal?.aborted) {
          return;
        }
        logError("Error precarregant les dades de les pestanyes", error);
      });
    }
  };

  if (typeof window.requestIdleCallback === "function") {
    const idle = window.requestIdleCallback(run, { timeout: 2000 });
    signal?.addEventListener("abort", () => window.cancelIdleCallback(idle), { once: true });
  } else {
    const timer = window.setTimeout(run, 1000);
    signal?.addEventListener("abort", () => window.clearTimeout(timer), { once: true });
  }
}
