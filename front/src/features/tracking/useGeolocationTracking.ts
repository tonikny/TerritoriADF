import { useCallback, useEffect, useState } from "react";
import { toast } from "react-toastify";
import { useLocalStorage } from "@/shared/hooks/useLocalStorage";
import { storageKey } from "@/utils/storageKeys";
import type { LatLon } from "@/map/core/types";

const geoAvailable =
  typeof navigator !== "undefined" && typeof navigator.geolocation?.watchPosition === "function";

export function useGeolocationTracking() {
  const [tracking, setTracking] = useLocalStorage<boolean>(storageKey("gps_follow"), false);
  const [position, setPosition] = useState<LatLon | null>(null);
  const [accuracy, setAccuracy] = useState<number | null>(null);

  useEffect(() => {
    if (!tracking || !geoAvailable) {
      return;
    }

    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        setPosition({ lat: pos.coords.latitude, lon: pos.coords.longitude });
        setAccuracy(pos.coords.accuracy);
      },
      () => {
        toast.error("No s'ha pogut obtenir la teva posició");
        setTracking(false);
      },
      {
        enableHighAccuracy: true,
        maximumAge: 10000,
        timeout: 10000,
      },
    );

    return () => {
      navigator.geolocation.clearWatch(watchId);
    };
  }, [tracking, setTracking]);

  /**
   * Encén o apaga el seguiment sense missatges d'èxit: qui ho demana (per
   * exemple la mesura de rumb) ja explica què passa. Retorna si l'estat s'ha
   * pogut canviar, perquè qui en depèn no continuï endavant.
   */
  const setTrackingEnabled = useCallback(
    (enabled: boolean): boolean => {
      if (enabled === tracking) {
        return true;
      }
      if (enabled && !geoAvailable) {
        toast.error("Geolocalització no disponible al teu navegador");
        return false;
      }
      if (!enabled) {
        setPosition(null);
        setAccuracy(null);
      }
      setTracking(enabled);
      return true;
    },
    [setTracking, tracking],
  );

  const toggleTracking = () => {
    if (!tracking && !geoAvailable) {
      toast.error("Geolocalització no disponible al teu navegador");
      return;
    }
    if (tracking) {
      setPosition(null);
      setAccuracy(null);
      toast.info("Seguiment de la posició desactivat");
    } else {
      toast.success("Seguiment de la posició activat");
    }
    setTracking((prev) => !prev);
  };

  return {
    tracking,
    toggleTracking,
    setTrackingEnabled,
    position,
    accuracy,
  };
}
