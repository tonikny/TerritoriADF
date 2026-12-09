import { useCallback, useState } from "react";

import { ENGINE_CAPABILITIES } from "@/map/core/capabilities";
import {
  clearEngineFailure,
  markEngineFailure,
  readEnginePreference,
  resolveEngine,
  resolveEngineDecision,
  storeEnginePreference,
  type EnginePreference,
} from "@/map/core/engineSelection";
import { engineErrorForReport } from "@/map/core/engineError";
import { reportEngineUsage } from "@/map/core/engineUsage";
import type { EngineId, FocusCommand, ViewState } from "@/map/core/types";
import { reportClientError } from "@/shared/errors/clientErrorReporter";

/**
 * Motor de mapa: preferència, selecció i fallback davant d'un error fatal.
 *
 * En canviar de motor el mapa es remunta amb la vista inicial desada, així que
 * es torna a centrar a la vista actual per no perdre el punt de treball.
 */
export function useMapEngine({
  view,
  requestFocus,
  clearFocus,
}: {
  view: ViewState | null;
  requestFocus: (command: FocusCommand) => void;
  clearFocus: () => void;
}) {
  const [preference, setPreference] = useState<EnginePreference>(() => readEnginePreference());
  const [engine, setEngine] = useState<EngineId>(() => resolveEngine());
  const capabilities = ENGINE_CAPABILITIES[engine];

  const changeEngine = useCallback(
    (next: EnginePreference) => {
      clearEngineFailure();
      setPreference(next);
      storeEnginePreference(next);
      clearFocus();
      const decision = resolveEngineDecision(next);
      setEngine(decision.engine);
      reportEngineUsage(decision);
      if (view) {
        requestFocus({ kind: "point", position: view.center, zoom: view.zoom });
      }
    },
    [clearFocus, requestFocus, view],
  );

  const handleFatalError = useCallback(
    (error?: unknown) => {
      // La caiguda sempre arriba a la canonada d'errors del navegador amb la
      // pila: el comptador diu quants casos de `failure` hi ha, i això diu per què.
      reportClientError("boundary", engineErrorForReport(error));
      // El cas de `failure` només existeix si veníem de MapLibre: si qui peta és
      // Leaflet no hi ha cap motor on caure i el comptador no hi té res a dir.
      if (engine === "maplibre") {
        markEngineFailure();
        // Un error fatal és la dada que més importa: quantes sessions cauen a Leaflet.
        reportEngineUsage({ engine: "leaflet", reason: "failure" });
      }
      clearFocus();
      setEngine("leaflet");
      if (view) {
        requestFocus({ kind: "point", position: view.center, zoom: view.zoom });
      }
    },
    [clearFocus, engine, requestFocus, view],
  );

  return { engine, preference, capabilities, changeEngine, handleFatalError };
}
