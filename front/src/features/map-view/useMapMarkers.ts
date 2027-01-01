import { useMemo } from "react";
import type { HidrantFeature } from "@territoriadf/contracts/hidrants";
import type { IncidenciaFeature } from "@territoriadf/contracts/incidencies";
import type { PuntInteresFeature } from "@territoriadf/contracts/puntsInteres";
import type { Position } from "@territoriadf/contracts/tracking";
import type { ReactNode } from "react";

import {
  createMarker,
  hidrantMarkers,
  incidenciaMarkers,
  measureStartMarker,
  measureTargetMarker,
  puntInteresMarkers,
  trackingMarkers,
  userMarker,
} from "@/map/core/builders";
import { fromLngLat } from "@/map/core/geometry";
import { titolMode } from "@/map/core/zoomThresholds";
import type { LatLon, MapMarkerSpec } from "@/map/core/types";

/**
 * Marcadors del mapa: hidrants, incidències, punts d'interès, unitats
 * OwnTracks, posició pròpia i el punt de creació.
 *
 * La composició viu aquí i no a `MapPanel` perquè depèn de nou fonts d'estat;
 * els *builders* de `map/core` fan la feina pura i aquest hook només decideix
 * quines capes estan actives. El popup arriba com a funció perquè els hooks no
 * poden importar components.
 */
export function useMapMarkers({
  features,
  incidenciaFeatures,
  puntInteresFeatures,
  positions,
  ownPosition,
  accuracy,
  maxMoveMeters,
  selectedNodeId,
  selectedIncidenciaId,
  selectedPuntInteresId,
  editing,
  draftPosition,
  incidenciaDraftPosition,
  puntInteresDraftPosition,
  creationPosition,
  measuring,
  onMeasure,
  measureStart,
  measureEnd,
  showHidrants,
  showIncidencies,
  showPuntsInteres,
  showPuntsInteresTitols,
  showIncidenciesTitols,
  zoom,
  showTracking,
  canCreate,
  onSelectNode,
  onSelectIncidencia,
  onSelectPuntInteres,
  onDragNode,
  onDragIncidencia,
  onDragPuntInteres,
  onOpenCreate,
  renderTrackingPopup,
}: {
  features: readonly HidrantFeature[];
  incidenciaFeatures: readonly IncidenciaFeature[];
  puntInteresFeatures: readonly PuntInteresFeature[];
  positions: Record<string, Position>;
  ownPosition: LatLon | null;
  accuracy: number | null;
  maxMoveMeters: number | null;
  selectedNodeId: string | null;
  selectedIncidenciaId: string | null;
  selectedPuntInteresId: string | null;
  editing: boolean;
  draftPosition: LatLon | null;
  incidenciaDraftPosition: LatLon | null;
  puntInteresDraftPosition: LatLon | null;
  creationPosition: LatLon | null;
  /** Mesura de distància i rumb activa: el clic als marcadors marca el punt. */
  measuring: boolean;
  onMeasure: (position: LatLon) => void;
  /** Inici de la mesura quan és un punt del mapa. */
  measureStart: LatLon | null;
  /** Final de la mesura. */
  measureEnd: LatLon | null;
  showHidrants: boolean;
  showIncidencies: boolean;
  showPuntsInteres: boolean;
  showPuntsInteresTitols: boolean;
  showIncidenciesTitols: boolean;
  /** Zoom neutral (convenció Leaflet): decideix si els títols surten tots o només en hover. */
  zoom: number;
  showTracking: boolean;
  canCreate: boolean;
  onSelectNode: (feature: HidrantFeature) => void;
  onSelectIncidencia: (feature: IncidenciaFeature) => void;
  onSelectPuntInteres: (feature: PuntInteresFeature) => void;
  onDragNode: (position: LatLon) => void;
  onDragIncidencia: (position: LatLon) => void;
  onDragPuntInteres: (position: LatLon) => void;
  onOpenCreate: (position: LatLon) => void;
  renderTrackingPopup: (username: string, position: Position) => ReactNode;
}): MapMarkerSpec[] {
  return useMemo(() => {
    const markers: MapMarkerSpec[] = [];
    const nodeMarkers: MapMarkerSpec[] = [];

    // Amb la mesura activa, el clic sobre un node marca el punt en lloc de
    // seleccionar-lo: el gest és el mateix que al mapa buit.
    const pointOf = (feature: { geometry: { coordinates: [number, number] } }) =>
      fromLngLat(feature.geometry.coordinates[0], feature.geometry.coordinates[1]);
    const selectNode = (feature: HidrantFeature) =>
      measuring ? onMeasure(pointOf(feature)) : onSelectNode(feature);
    const selectIncidencia = (feature: IncidenciaFeature) =>
      measuring ? onMeasure(pointOf(feature)) : onSelectIncidencia(feature);
    const selectPuntInteres = (feature: PuntInteresFeature) =>
      measuring ? onMeasure(pointOf(feature)) : onSelectPuntInteres(feature);

    if (showHidrants) {
      nodeMarkers.push(
        ...hidrantMarkers(features, {
          selectedId: measuring ? null : selectedNodeId,
          editingId: editing ? selectedNodeId : null,
          draftPosition,
          maxMoveMeters,
          onSelect: selectNode,
          onDrag: (_feature, position) => onDragNode(position),
        }),
      );
    }

    if (showIncidencies) {
      nodeMarkers.push(
        ...incidenciaMarkers(incidenciaFeatures, {
          selectedId: measuring ? null : selectedIncidenciaId,
          editingId: editing ? selectedIncidenciaId : null,
          draftPosition: incidenciaDraftPosition,
          titolMode: titolMode(showIncidenciesTitols, zoom),
          onSelect: selectIncidencia,
          onDrag: (_feature, position) => onDragIncidencia(position),
        }),
      );
    }

    if (showPuntsInteres) {
      nodeMarkers.push(
        ...puntInteresMarkers(puntInteresFeatures, {
          selectedId: measuring ? null : selectedPuntInteresId,
          editingId: editing ? selectedPuntInteresId : null,
          draftPosition: puntInteresDraftPosition,
          titolMode: titolMode(showPuntsInteresTitols, zoom),
          onSelect: selectPuntInteres,
          onDrag: (_feature, position) => onDragPuntInteres(position),
        }),
      );
    }

    markers.push(...nodeMarkers);

    if (showTracking) {
      markers.push(...trackingMarkers(positions, renderTrackingPopup));
    }

    if (ownPosition) {
      markers.push(
        userMarker(ownPosition, accuracy, canCreate ? () => onOpenCreate(ownPosition) : undefined),
      );
    }

    if (measureStart) {
      markers.push(measureStartMarker(measureStart));
    }

    if (measureEnd) {
      markers.push(measureTargetMarker(measureEnd));
    }

    if (creationPosition) {
      markers.push(createMarker(creationPosition));
    }

    return markers;
  }, [
    accuracy,
    canCreate,
    creationPosition,
    draftPosition,
    editing,
    features,
    incidenciaDraftPosition,
    incidenciaFeatures,
    maxMoveMeters,
    measureEnd,
    measureStart,
    measuring,
    onDragIncidencia,
    onDragNode,
    onDragPuntInteres,
    onMeasure,
    onOpenCreate,
    onSelectIncidencia,
    onSelectNode,
    onSelectPuntInteres,
    ownPosition,
    positions,
    puntInteresDraftPosition,
    puntInteresFeatures,
    renderTrackingPopup,
    selectedIncidenciaId,
    selectedNodeId,
    selectedPuntInteresId,
    showHidrants,
    showIncidencies,
    showIncidenciesTitols,
    showPuntsInteres,
    showPuntsInteresTitols,
    showTracking,
    zoom,
  ]);
}
