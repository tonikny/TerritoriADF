import { useEffect, useRef } from "react";

import type { HidrantFeature } from "@territoriadf/contracts/hidrants";
import type { IncidenciaFeature } from "@territoriadf/contracts/incidencies";
import type { PuntInteresFeature } from "@territoriadf/contracts/puntsInteres";

/**
 * Deep links `?node=`, `?incidencia=` i `?punt=`: s'obren un sol cop, quan les
 * dades de l'ADF ja han arribat. Cada id té el seu `ref` perquè un refresc de
 * dades no torni a obrir el panell que l'usuari ja ha tancat. El punt d'interès
 * es demana per id si no és a la llista (pot ser d'una altra ADF activa).
 *
 * Es manté la compatibilitat amb enllaços antics de `?node=` que apuntaven a
 * una incidència.
 */
export function useMapDeepLinks({
  nodeId,
  incidenciaId,
  puntId,
  features,
  incidenciaFeatures,
  puntInteresFeatures,
  fetchPuntInteres,
  selectNode,
  selectIncidencia,
  selectPuntInteres,
}: {
  nodeId: string | null;
  incidenciaId: string | null;
  puntId: string | null;
  features: readonly HidrantFeature[];
  incidenciaFeatures: readonly IncidenciaFeature[];
  puntInteresFeatures: readonly PuntInteresFeature[];
  fetchPuntInteres: (id: string) => Promise<PuntInteresFeature | null>;
  selectNode: (feature: HidrantFeature) => void;
  selectIncidencia: (feature: IncidenciaFeature) => void;
  selectPuntInteres: (feature: PuntInteresFeature) => void;
}) {
  const handledNode = useRef<string | null>(null);
  const handledIncidencia = useRef<string | null>(null);
  const handledPunt = useRef<string | null>(null);

  useEffect(() => {
    if (!nodeId || handledNode.current === nodeId) {
      return;
    }
    const hidrant = features.find((feature) => feature.id === nodeId);
    if (hidrant) {
      handledNode.current = nodeId;
      selectNode(hidrant);
      return;
    }
    // Compatibilitat amb enllaços antics, quan les incidències també feien servir `node`.
    const incidencia = incidenciaFeatures.find((feature) => feature.id === nodeId);
    if (incidencia) {
      handledNode.current = nodeId;
      selectIncidencia(incidencia);
    }
  }, [nodeId, features, incidenciaFeatures, selectNode, selectIncidencia]);

  useEffect(() => {
    if (!incidenciaId || handledIncidencia.current === incidenciaId) {
      return;
    }
    const incidencia = incidenciaFeatures.find((feature) => feature.id === incidenciaId);
    if (incidencia) {
      handledIncidencia.current = incidenciaId;
      selectIncidencia(incidencia);
    }
  }, [incidenciaId, incidenciaFeatures, selectIncidencia]);

  useEffect(() => {
    if (!puntId || handledPunt.current === puntId) {
      return;
    }
    const existing = puntInteresFeatures.find((feature) => feature.id === puntId);
    if (existing) {
      handledPunt.current = puntId;
      selectPuntInteres(existing);
    }
  }, [puntId, puntInteresFeatures, selectPuntInteres]);

  // La petició de detall no s'ha de cancel·lar quan arriba la llista: si no,
  // un enllaç `?punt=` obert mentre la llista encara carrega es perdria.
  useEffect(() => {
    if (!puntId || handledPunt.current === puntId) {
      return;
    }
    let cancelled = false;
    void fetchPuntInteres(puntId).then((feature) => {
      if (!cancelled && feature && handledPunt.current !== puntId) {
        handledPunt.current = puntId;
        selectPuntInteres(feature);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [puntId, fetchPuntInteres, selectPuntInteres]);
}
