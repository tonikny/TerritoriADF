import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "react-toastify";

import type { LatLon } from "@/map/core/types";

/**
 * Mesura de rumb: una línia recta de la posició pròpia al punt que l'usuari
 * marca amb un clic al mapa, amb la distància i l'orientació a l'etiqueta.
 *
 * El punt es desa en coordenades, no en píxels: quan el GPS es mou, la línia i
 * les xifres es tornen a calcular soles. La línia viu a `map/core/builders`
 * (`bearingPolylines`) i el punt a `measureTargetMarker`; aquí només hi ha
 * l'estat de la mesura i el GPS que necessita.
 *
 * Encendre l'eina encén el seguiment de la posició si estava apagat, i apagar
 * l'eina el torna a apagar només si l'havia encès ella: si l'usuari ja el tenia
 * actiu, es queda com era.
 */
export function useMapBearing({
  tracking,
  setTrackingEnabled,
}: {
  /** Seguiment de la posició actiu. */
  tracking: boolean;
  /** Encén o apaga el seguiment; diu si l'estat s'ha pogut canviar. */
  setTrackingEnabled: (enabled: boolean) => boolean;
}) {
  const [active, setActive] = useState(false);
  const [target, setTarget] = useState<LatLon | null>(null);
  /** Si el GPS el va encendre l'eina, en sortir del mode es torna a apagar. */
  const ownsGps = useRef(false);

  const clear = useCallback(() => {
    setActive(false);
    setTarget(null);
    if (ownsGps.current) {
      ownsGps.current = false;
      setTrackingEnabled(false);
    }
  }, [setTrackingEnabled]);

  const toggle = useCallback(() => {
    if (active) {
      clear();
      return;
    }
    if (!tracking) {
      // Si el navegador no pot fer GPS, `setTrackingEnabled` ja avisa i no
      // s'activa el mode: no s'ha de quedar penjat sense línia.
      ownsGps.current = setTrackingEnabled(true);
      if (!ownsGps.current) {
        return;
      }
    }
    setActive(true);
    toast.info("Toca el mapa al punt que vols mesurar");
  }, [active, clear, setTrackingEnabled, tracking]);

  // Si el GPS s'atura mentre es mesura (permís denegat, posició perduda o
  // apagat a mà), el mode es tanca i el punt es descarta. Només compta si
  // abans havia estat engegat: en activar-lo, qui el governa pot trigar un
  // render a reflectir-ho i el mode no s'ha de tancar tot sol.
  const hadTracking = useRef(tracking);

  useEffect(() => {
    if (tracking) {
      hadTracking.current = true;
      return;
    }
    if (!active || !hadTracking.current) {
      return;
    }
    ownsGps.current = false;
    setActive(false);
    setTarget(null);
  }, [active, tracking]);

  /** Clic al mapa: fixa o mou el punt final de la mesura. */
  const mark = useCallback((position: LatLon) => setTarget(position), []);

  return { active, target, toggle, mark, clear };
}
