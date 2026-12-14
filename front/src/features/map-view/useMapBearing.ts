import { useCallback, useRef, useState } from "react";
import { toast } from "react-toastify";

import { distanceMeters } from "@/map/core/geometry";
import type { LatLon } from "@/map/core/types";

/** D'on surt un extrem de la mesura: el GPS propi (en directe) o un punt del mapa. */
type MeasureMode = "gps" | "point";

/** Els dos extrems de la mesura. */
export type MeasureEndpoint = "start" | "end";

/** Dues marques més a prop que això, dins de la finestra, són el mateix gest. */
const SAME_GESTURE_MS = 300;
const SAME_GESTURE_METERS = 25;

/**
 * Mesura de distància i rumb entre dos punts.
 *
 * Cada extrem pot ser el GPS propi (llavors segueix la posició) o un punt del
 * mapa. Els punts es desen en coordenades, així que la línia i les xifres es
 * recalculen soles.
 *
 * Només s'encén el GPS quan l'usuari tria un extrem «GPS»; la mesura no el toca
 * en cap altre moment. La línia viu a `map/core/builders` i el panell a
 * `MeasurePanel`.
 */
export function useMapBearing({
  position,
  tracking,
  setTrackingEnabled,
}: {
  /** Posició pròpia, si el GPS està actiu. */
  position: LatLon | null;
  /** Seguiment de la posició actiu. */
  tracking: boolean;
  /** Encén el seguiment; diu si l'estat s'ha pogut canviar. */
  setTrackingEnabled: (enabled: boolean) => boolean;
}) {
  const [active, setActive] = useState(false);
  const [startMode, setStartMode] = useState<MeasureMode>("point");
  const [endMode, setEndMode] = useState<MeasureMode>("point");
  const [start, setStart] = useState<LatLon | null>(null);
  const [end, setEnd] = useState<LatLon | null>(null);
  /** Última marca i quan s'hi va fer, per no comptar dos cops el mateix gest. */
  const lastMark = useRef<{ at: number; point: LatLon } | null>(null);

  /** Punts efectius: el GPS en directe o el punt marcat. */
  const from = startMode === "gps" ? position : start;
  const to = endMode === "gps" ? position : end;

  /** Torna al primer pas: cap punt i els dos extrems es marquen al mapa. */
  const clearPoints = useCallback(() => {
    setStartMode("point");
    setEndMode("point");
    setStart(null);
    setEnd(null);
  }, []);

  const close = useCallback(() => {
    setActive(false);
    clearPoints();
  }, [clearPoints]);

  /** Obre o tanca l'eina; no fa cap avís, l'estat es llegeix al panell. */
  const toggle = useCallback(() => {
    if (active) {
      close();
      return;
    }
    setActive(true);
  }, [active, close]);

  /**
   * Posa un extrem al GPS propi i encén el seguiment si estava apagat. És
   * l'únic moment en què la mesura fa un toast: el GPS no s'engega sol.
   */
  const useOwnPosition = useCallback(
    (endpoint: MeasureEndpoint) => {
      if (endpoint === "start") {
        setStartMode("gps");
        setStart(null);
      } else {
        setEndMode("gps");
        setEnd(null);
      }
      if (!tracking && setTrackingEnabled(true)) {
        toast.success("Seguiment de la posició activat");
      }
    },
    [setTrackingEnabled, tracking],
  );

  /**
   * Clic al mapa: el primer punt és l'inici i la resta mouen el final.
   *
   * Amb un marcador a sobre, el clic arriba dues vegades (del marcador i del
   * mapa) i amb coordenades lleugerament diferents; la segona es descarta per
   * no convertir-la en el punt final d'una línia de pocs metres.
   */
  const mark = useCallback(
    (point: LatLon) => {
      const now = Date.now();
      const previous = lastMark.current;
      if (
        previous &&
        now - previous.at < SAME_GESTURE_MS &&
        distanceMeters(previous.point, point) < SAME_GESTURE_METERS
      ) {
        return;
      }
      lastMark.current = { at: now, point };

      if (startMode === "point" && start === null) {
        setStart(point);
        return;
      }
      if (endMode === "point") {
        setEnd(point);
      }
    },
    [endMode, start, startMode],
  );

  return {
    active,
    startMode,
    endMode,
    start,
    end,
    from,
    to,
    toggle,
    mark,
    useOwnPosition,
    clearPoints,
  };
}

export type MeasureState = ReturnType<typeof useMapBearing>;
