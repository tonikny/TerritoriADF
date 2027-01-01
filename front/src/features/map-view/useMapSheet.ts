import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "react-toastify";

import type { Adf } from "@territoriadf/contracts/adfs";
import type { HidrantFeature } from "@territoriadf/contracts/hidrants";
import type { IncidenciaFeature } from "@territoriadf/contracts/incidencies";
import type { PuntInteresFeature } from "@territoriadf/contracts/puntsInteres";
import type { SessionUser } from "@territoriadf/contracts/users";

import { fromLngLat } from "@/map/core/geometry";
import type { FocusCommand, LatLon } from "@/map/core/types";
import { getBottomSheetInset } from "@/map/shared/uiInset";
import { viewerKey } from "@/shared/query/keys";
import { isPointInBoundary } from "@/utils/boundary";
import { setIncidenciaUrlParam, setNodeUrlParam, setPuntInteresUrlParam } from "@/utils/urlParams";
import type { CreateType } from "./createType";

/**
 * Què hi ha obert al bottomsheet: un hidrant, una incidència, un punt
 * d'interès o una creació.
 *
 * És un sol hook perquè només hi pot haver una cosa oberta: obrir-ne una en
 * tanca una altra. Els guards de creació són els mateixos per a les tres vies
 * (clic, menú contextual i long press): només es crea a l'ADF pròpia (l'admin,
 * a qualsevol) i dins del límit de l'ADF activa.
 */
export function useMapSheet({
  features,
  incidenciaFeatures,
  puntInteresFeatures,
  user,
  activeAdf,
  boundaryGeojson,
  onFocus,
  requestFocus,
}: {
  features: readonly HidrantFeature[];
  incidenciaFeatures: readonly IncidenciaFeature[];
  puntInteresFeatures: readonly PuntInteresFeature[];
  user: SessionUser | null;
  activeAdf: Adf | null;
  boundaryGeojson: string | null;
  onFocus: (target: LatLon) => void;
  requestFocus: (command: FocusCommand) => void;
}) {
  const [selectedNode, setSelectedNode] = useState<HidrantFeature | null>(null);
  const [selectedIncidencia, setSelectedIncidencia] = useState<IncidenciaFeature | null>(null);
  const [selectedPuntInteres, setSelectedPuntInteres] = useState<PuntInteresFeature | null>(null);
  const [editing, setEditing] = useState(false);
  const [draftPosition, setDraftPosition] = useState<LatLon | null>(null);
  const [incidenciaDraftPosition, setIncidenciaDraftPosition] = useState<LatLon | null>(null);
  const [puntInteresDraftPosition, setPuntInteresDraftPosition] = useState<LatLon | null>(null);
  const [createPosition, setCreatePosition] = useState<LatLon | null>(null);
  const [createForm, setCreateForm] = useState<CreateType>(null);

  /** Tanca el panell: selecció, edició, esborrany i creació. */
  const close = useCallback(() => {
    setNodeUrlParam(null);
    setIncidenciaUrlParam(null);
    setPuntInteresUrlParam(null);
    setSelectedNode(null);
    setSelectedIncidencia(null);
    setSelectedPuntInteres(null);
    setEditing(false);
    setDraftPosition(null);
    setIncidenciaDraftPosition(null);
    setPuntInteresDraftPosition(null);
    setCreatePosition(null);
    setCreateForm(null);
  }, []);

  // En canviar d'ADF o de visor (rol «veure com»), el que hi ha obert pertany a
  // l'anterior: es tanca en lloc de quedar-se al panell un hidrant d'una altra
  // ADF o una edició oberta per un altre rol. No s'aplica al primer render,
  // perquè aleshores la selecció encara pot arribar pel deep link `?node=`.
  const view = `${activeAdf?.id ?? null}:${viewerKey(user)}`;
  const previousView = useRef(view);
  useEffect(() => {
    if (previousView.current === view) {
      return;
    }
    previousView.current = view;
    close();
  }, [view, close]);

  const selectNode = useCallback(
    (feature: HidrantFeature) => {
      close();
      setNodeUrlParam(feature.id);
      setSelectedNode(feature);
      onFocus(fromLngLat(feature.geometry.coordinates[0], feature.geometry.coordinates[1]));
    },
    [close, onFocus],
  );

  const selectIncidencia = useCallback(
    (feature: IncidenciaFeature) => {
      close();
      setIncidenciaUrlParam(feature.id);
      setSelectedIncidencia(feature);
      onFocus(fromLngLat(feature.geometry.coordinates[0], feature.geometry.coordinates[1]));
    },
    [close, onFocus],
  );

  const selectPuntInteres = useCallback(
    (feature: PuntInteresFeature) => {
      close();
      setPuntInteresUrlParam(feature.id);
      setSelectedPuntInteres(feature);
      onFocus(fromLngLat(feature.geometry.coordinates[0], feature.geometry.coordinates[1]));
    },
    [close, onFocus],
  );

  /** Selecció per id (llistes, alertes, enllaços interns). */
  const selectNodeById = useCallback(
    (id: string) => {
      const feature = features.find((candidate) => candidate.id === id);
      if (feature) {
        selectNode(feature);
      }
    },
    [features, selectNode],
  );

  const openCreation = useCallback(
    (target: LatLon) => {
      if (!user) {
        return;
      }
      if (user.role !== "admin" && user.adf_id && activeAdf && activeAdf.id !== user.adf_id) {
        toast.warning("Només pots crear hidrants, incidències i punts d'interès a la teva ADF");
        return;
      }
      if (!isPointInBoundary(target.lat, target.lon, boundaryGeojson)) {
        toast.warning("Coordenades fora del límit de l'ADF");
        return;
      }
      close();
      setCreatePosition(target);
      setCreateForm("selection");
      window.setTimeout(() => {
        requestFocus({
          kind: "point",
          position: target,
          keepZoom: true,
          insetBottom: getBottomSheetInset(),
        });
      }, 400);
    },
    [activeAdf, boundaryGeojson, close, requestFocus, user],
  );

  /** En sortir del mode edició es descarta la posició arrossegada sense desar. */
  const toggleEditing = useCallback(() => {
    if (editing) {
      setDraftPosition(null);
      setIncidenciaDraftPosition(null);
      setPuntInteresDraftPosition(null);
    }
    setEditing(!editing);
  }, [editing]);

  // Després d'un refresc d'hidrants, la selecció apunta a l'objecte vell: si
  // el node encara existeix, es reemplaça per la versió nova (i si ha
  // desaparegut, es manté el que hi havia fins que l'usuari tanqui el panell).
  useEffect(() => {
    if (!selectedNode) {
      return;
    }
    const updated = features.find((feature) => feature.id === selectedNode.id);
    if (updated && updated !== selectedNode) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- sincronitza la selecció amb dades refrescades
      setSelectedNode(updated);
    }
  }, [features, selectedNode]);

  // El mateix per a la incidència: després de desar un moviment, la selecció ha
  // de mostrar la posició nova i no la vella.
  useEffect(() => {
    if (!selectedIncidencia) {
      return;
    }
    const updated = incidenciaFeatures.find((feature) => feature.id === selectedIncidencia.id);
    if (updated && updated !== selectedIncidencia) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- sincronitza la selecció amb dades refrescades
      setSelectedIncidencia(updated);
    }
  }, [incidenciaFeatures, selectedIncidencia]);

  // I per al punt d'interès, després d'editar-lo o si l'han esborrat d'una altra sessió.
  useEffect(() => {
    if (!selectedPuntInteres) {
      return;
    }
    const updated = puntInteresFeatures.find((feature) => feature.id === selectedPuntInteres.id);
    if (updated && updated !== selectedPuntInteres) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- sincronitza la selecció amb dades refrescades
      setSelectedPuntInteres(updated);
    }
  }, [puntInteresFeatures, selectedPuntInteres]);

  return {
    selectedNode,
    selectedIncidencia,
    selectedPuntInteres,
    editing,
    draftPosition,
    incidenciaDraftPosition,
    puntInteresDraftPosition,
    setEditing,
    toggleEditing,
    setDraftPosition,
    setIncidenciaDraftPosition,
    setPuntInteresDraftPosition,
    selectNode,
    selectIncidencia,
    selectPuntInteres,
    selectNodeById,
    close,
    creation: {
      position: createPosition,
      form: createForm,
      open: openCreation,
      setPosition: setCreatePosition,
      setForm: setCreateForm,
    },
  };
}
