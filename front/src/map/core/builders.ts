// Constructors de les especificacions que reben els motors de mapa.
//
// Són funcions pures: no llegeixen estat, no criden hooks i no toquen el DOM.
// Així la composició de marcadors, polígons i línies es pot provar sense muntar
// cap mapa (vegeu `builders.test.ts`) i `MapPanel` només decideix *què* es pinta.
import type { HidrantFeature } from "@territoriadf/contracts/hidrants";
import type { IncidenciaFeature } from "@territoriadf/contracts/incidencies";
import type { PuntInteresFeature } from "@territoriadf/contracts/puntsInteres";
import type { Position } from "@territoriadf/contracts/tracking";
import type { MultiPolygon, Polygon } from "geojson";
import type { ReactNode } from "react";

import { clampToMaxDistance, fromLngLat } from "./geometry";
import type { TitolMode } from "./zoomThresholds";
import type { LatLon, MapMarkerSpec, MapPolygonSpec, MapPolylineSpec } from "./types";
import {
  CREATE_ICON,
  MEASURE_START_ICON,
  MEASURE_TARGET_ICON,
  USER_ICON,
  ageColor,
  hidrantIcon,
  incidenciaIcon,
  puntInteresIcon,
  trackingPin,
} from "@/map/shared/markerIcons";

const HIDRANT_RING = "hydrant-ring";
const INCIDENCIA_RING = "incidencia-ring";

/** Radi de moviment permès mentre s'arrossega un hidrant. */
const MOVE_RADIUS_STYLE = { color: "#eab308", fillOpacity: 0.08, weight: 1 } as const;

export interface HidrantMarkerOptions {
  selectedId: string | null;
  /** Hidrant en edició: només aquest es pot arrossegar. */
  editingId: string | null;
  draftPosition: LatLon | null;
  /** Límit de moviment; `null` mentre no arriba la configuració del backend. */
  maxMoveMeters: number | null;
  onSelect: (feature: HidrantFeature) => void;
  onDrag: (feature: HidrantFeature, position: LatLon) => void;
}

/**
 * Marcadors d'hidrants. Mentre se n'arrossega un, la resta deixen de ser
 * clicables: el clic podria canviar la selecció i perdre el moviment en curs.
 */
export function hidrantMarkers(
  features: readonly HidrantFeature[],
  { selectedId, editingId, draftPosition, maxMoveMeters, onSelect, onDrag }: HidrantMarkerOptions,
): MapMarkerSpec[] {
  return features.map((feature) => {
    const origin = fromLngLat(feature.geometry.coordinates[0], feature.geometry.coordinates[1]);
    const maxMeters = maxMoveMeters !== null && editingId === feature.id ? maxMoveMeters : null;
    const ui = feature.properties.ui_fields;
    const address = `${ui.street ?? ""} ${ui.num ?? ""}`.trim();
    return {
      id: `hydrant-${feature.id}`,
      position: maxMeters !== null && draftPosition !== null ? draftPosition : origin,
      icon: hidrantIcon(feature),
      label: `Hidrant ${address || "sense adreça"} (${ui.estat || "sense estat"})`,
      selected: selectedId === feature.id,
      ringClassName: HIDRANT_RING,
      draggable: maxMeters !== null,
      // El cercle queda fix a l'origen: en arrossegar-lo, el límit no es mou amb
      // el marcador (si no, no limitaria res).
      circle:
        maxMeters !== null
          ? { radiusMeters: maxMeters, center: origin, ...MOVE_RADIUS_STYLE }
          : undefined,
      onClick: maxMeters !== null ? undefined : () => onSelect(feature),
      onDragEnd:
        maxMeters !== null
          ? (next) => onDrag(feature, clampToMaxDistance(origin, next, maxMeters))
          : undefined,
    };
  });
}

export interface IncidenciaMarkerOptions {
  selectedId: string | null;
  /** Incidència en edició: només aquesta es pot arrossegar, sense límit. */
  editingId: string | null;
  draftPosition: LatLon | null;
  titolMode: TitolMode;
  onSelect: (feature: IncidenciaFeature) => void;
  onDrag: (feature: IncidenciaFeature, position: LatLon) => void;
}

/**
 * Marcadors d'incidències. En edició, el marcador és arrossegable sense radi
 * de límit: el servidor encara comprova que quedi dins de l'ADF.
 */
export function incidenciaMarkers(
  features: readonly IncidenciaFeature[],
  { selectedId, editingId, draftPosition, titolMode, onSelect, onDrag }: IncidenciaMarkerOptions,
): MapMarkerSpec[] {
  return features.map((feature) => {
    const origin = fromLngLat(feature.geometry.coordinates[0], feature.geometry.coordinates[1]);
    const editingThis = editingId === feature.id;
    return {
      id: `incidencia-${feature.id}`,
      position: editingThis && draftPosition !== null ? draftPosition : origin,
      icon: incidenciaIcon(feature, titolMode),
      label: `Incidència ${feature.properties.titol}`,
      selected: selectedId === feature.id,
      ringClassName: INCIDENCIA_RING,
      // Per sobre dels hidrants (sense zIndex, per tant 0).
      zIndex: 1,
      draggable: editingThis,
      onClick: editingThis ? undefined : () => onSelect(feature),
      onDragEnd: editingThis ? (next) => onDrag(feature, next) : undefined,
    };
  });
}

export interface PuntInteresMarkerOptions {
  selectedId: string | null;
  /** Punt en edició: només aquest es pot arrossegar. */
  editingId: string | null;
  draftPosition: LatLon | null;
  titolMode: TitolMode;
  onSelect: (feature: PuntInteresFeature) => void;
  onDrag: (feature: PuntInteresFeature, position: LatLon) => void;
}

/**
 * Marcadors de punts d'interès. Es pinten per sobre d'hidrants i incidències
 * (zIndex 2). El punt en edició es pot arrossegar com una incidència.
 */
export function puntInteresMarkers(
  features: readonly PuntInteresFeature[],
  { selectedId, editingId, draftPosition, titolMode, onSelect, onDrag }: PuntInteresMarkerOptions,
): MapMarkerSpec[] {
  return features.map((feature) => {
    const origin = fromLngLat(feature.geometry.coordinates[0], feature.geometry.coordinates[1]);
    const editingThis = editingId === feature.id;
    return {
      id: `punt-interes-${feature.id}`,
      position: editingThis && draftPosition !== null ? draftPosition : origin,
      icon: puntInteresIcon(feature, titolMode),
      label: `Punt d'interès ${feature.properties.titol}`,
      selected: selectedId === feature.id,
      ringClassName: HIDRANT_RING,
      zIndex: 2,
      draggable: editingThis,
      onClick: editingThis ? undefined : () => onSelect(feature),
      onDragEnd: editingThis ? (next) => onDrag(feature, next) : undefined,
    };
  });
}

/**
 * Marcadors OwnTracks. El popup el pinta qui crida (és JSX i no ha de viure a
 * `map/core`); el color de l'etiqueta surt de l'antiguitat de la posició.
 */
export function trackingMarkers(
  positions: Record<string, Position>,
  renderPopup: (username: string, position: Position) => ReactNode,
): MapMarkerSpec[] {
  return Object.entries(positions).map(([username, tracked]) => ({
    id: `tracking-${username}`,
    position: { lat: tracked.lat, lon: tracked.lon },
    label: `Posició de ${username}`,
    icon: trackingPin(username, ageColor(tracked.receivedAt || tracked.timestamp * 1000)),
    // Per sota dels controls de la UI (z-990); vegeu `MapMarkerSpec.zIndex`.
    zIndex: 10,
    popup: renderPopup(username, tracked),
  }));
}

export function userMarker(
  position: LatLon,
  accuracy: number | null,
  onCreate?: () => void,
): MapMarkerSpec {
  return {
    id: "user-position",
    position,
    label: "La meva posició",
    icon: USER_ICON,
    zIndex: 20,
    circle: accuracy
      ? { radiusMeters: accuracy, color: "#014a1e", fillOpacity: 0.2, weight: 1 }
      : undefined,
    onClick: onCreate,
  };
}

/** Inici de la mesura quan és un punt del mapa (amb GPS el pinta el marcador propi). */
export function measureStartMarker(position: LatLon): MapMarkerSpec {
  return {
    id: "measure-start",
    position,
    label: "Inici de la mesura",
    icon: MEASURE_START_ICON,
    interactive: false,
    zIndex: 25,
  };
}

/** Punt final de la mesura, el que marca l'usuari. */
export function measureTargetMarker(position: LatLon): MapMarkerSpec {
  return {
    id: "measure-target",
    position,
    label: "Final de la mesura",
    icon: MEASURE_TARGET_ICON,
    interactive: false,
    zIndex: 25,
  };
}

/** Punt on es crearà el node mentre es tria el tipus. */
export function createMarker(position: LatLon): MapMarkerSpec {
  return {
    id: "create-position",
    position,
    label: "Punt de creació",
    icon: CREATE_ICON,
    interactive: false,
    zIndex: 30,
  };
}

export type BoundaryGeometry = {
  mask: Polygon | MultiPolygon | null;
  boundary: Polygon | MultiPolygon | null;
};

/**
 * Polígons de l'ADF: la màscara enfosqueix el que queda fora del límit o, amb
 * una capa tècnica activa, es dibuixa només la frontera discontínua.
 */
export function boundaryPolygons(
  area: BoundaryGeometry,
  { adfId, technicalLayerActive }: { adfId: number | null; technicalLayerActive: boolean },
): MapPolygonSpec[] {
  const suffix = adfId ?? "none";

  if (!technicalLayerActive && area.mask) {
    return [
      {
        id: `adf-mask-${suffix}`,
        geometry: area.mask,
        style: {
          fillColor: "#000000",
          fillOpacity: 0.4,
          color: "transparent",
          weight: 0,
          opacity: 0,
        },
      },
    ];
  }

  if (technicalLayerActive && area.boundary) {
    return [
      {
        id: `adf-boundary-${suffix}`,
        geometry: area.boundary,
        style: {
          fillColor: "transparent",
          fillOpacity: 0,
          color: "#333333",
          weight: 3,
          opacity: 0.6,
          dashArray: "5, 10",
        },
      },
    ];
  }

  return [];
}

export type RouteLine = {
  coordinates: [number, number][];
  distanceKm: number;
  durationMin: number;
};

/**
 * Línia recta entre els dos punts de la mesura. Dues línies: la de sota fa de
 * contorn sobre qualsevol mapa base, i la de dalt és discontínua perquè no es
 * confongui amb una ruta. Les xifres surten al panell, no al mapa.
 */
export function bearingPolylines(from: LatLon | null, to: LatLon | null): MapPolylineSpec[] {
  if (!from || !to) {
    return [];
  }
  const coordinates: [number, number][] = [
    [from.lon, from.lat],
    [to.lon, to.lat],
  ];
  return [
    {
      id: "bearing-shadow",
      coordinates,
      style: { color: "#111827", weight: 7, opacity: 0.25 },
    },
    {
      id: "bearing-main",
      coordinates,
      style: { color: "#b91c1c", weight: 3, opacity: 0.95, dashArray: "8, 6" },
    },
  ];
}

/** Dues línies per donar profunditat a la ruta, amb la durada a la principal. */
export function routePolylines(route: RouteLine | null): MapPolylineSpec[] {
  if (!route) {
    return [];
  }
  return [
    {
      id: "route-shadow",
      coordinates: route.coordinates,
      style: { color: "#666666", weight: 10, opacity: 0.3 },
    },
    {
      id: "route-main",
      coordinates: route.coordinates,
      style: { color: "#014a1e", weight: 6, opacity: 0.9 },
      label: {
        text: `${Math.round(route.durationMin)} min – ${route.distanceKm.toFixed(1)} km`,
      },
    },
  ];
}
