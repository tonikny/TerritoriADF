import { useEffect, useSyncExternalStore } from "react";

import { isOnline, subscribeOnline, verifyConnection } from "@/utils/connectivity";

/**
 * Segueix si el servidor respon.
 *
 * Els esdeveniments `online`/`offline` del navegador només disparen una sonda:
 * `navigator.onLine` pot dir `false` amb connexió real i no sempre dispara
 * `online` en tornar. Per això, en muntar amb el navegador «offline» i en
 * recuperar el focus o la visibilitat mentre l'estat és fora de línia, es torna
 * a preguntar al servidor.
 */
export function useOnlineStatus(): boolean {
  const online = useSyncExternalStore(subscribeOnline, isOnline);

  useEffect(() => {
    const check = () => {
      void verifyConnection();
    };
    const checkIfOffline = () => {
      if (!isOnline()) {
        check();
      }
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        checkIfOffline();
      }
    };
    window.addEventListener("online", check);
    window.addEventListener("offline", check);
    window.addEventListener("focus", checkIfOffline);
    document.addEventListener("visibilitychange", onVisibilityChange);
    checkIfOffline();
    return () => {
      window.removeEventListener("online", check);
      window.removeEventListener("offline", check);
      window.removeEventListener("focus", checkIfOffline);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, []);

  return online;
}
