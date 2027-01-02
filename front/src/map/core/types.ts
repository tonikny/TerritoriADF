import type { ReactNode } from "react";
import type { MultiPolygon, Polygon } from "geojson";

/** Coordenada d'interfície: ordre humà (lat/lon). Les dades GeoJSON van en [lon, lat]. */
export type LatLon = { lat: number; lon: number };

export type GeoBounds = { south: number; west: number; north: number; east: number };

/**
 * Vista del mapa. El zoom segueix la convenció de Leaflet (món = 256·2^zoom px)
 * perquè és la que ja hi ha desada a localStorage. L'adaptador MapLibre fa +1/-1.
 */
export type ViewState = {
  center: LatLon;
  zoom: number;
  pitch?: number | undefined;
  bearing?: number | undefined;
};

export type EngineId = "leaflet" | "maplibre";

export type EngineCapabilities = {
  webgl: boolean;
  pitch: boolean;
  terrain: boolean;
};

export type MarkerIcon =
  | {
      kind: "image";
      url: string;
      size: [number, number];
      anchor: [number, number];
      /** Punt on s'ancora el popup, relatiu a `anchor` (per defecte, a sobre). */
      popupAnchor?: [number, number] | undefined;
      shadowUrl?: string | undefined;
      shadowSize?: [number, number] | undefined;
    }
  | {
      kind: "html";
      html: string;
      size: [number, number];
      anchor: [number, number];
      /** Punt on s'ancora el popup, relatiu a `anchor` (per defecte, a sobre). */
      popupAnchor?: [number, number] | undefined;
      className?: string | undefined;
    };

type MarkerCircle = {
  radiusMeters: number;
  /** Centre del cercle; si falta, s'usa el del marcador. */
  center?: LatLon | undefined;
  color: string;
  fillOpacity?: number | undefined;
  weight?: number | undefined;
};

export type MapMarkerSpec = {
  id: string;
  position: LatLon;
  icon: MarkerIcon;
  /** Nom per a lectors de pantalla i teclat (l'adaptador el posa a l'`alt`). */
  label?: string | undefined;
  /** Anell de selecció dibuixat dins del marcador, centrat al punt (classe CSS pròpia). */
  selected?: boolean | undefined;
  ringClassName?: string | undefined;
  /** `false` per marcadors decoratius (anells, etc.). */
  interactive?: boolean | undefined;
  draggable?: boolean | undefined;
  circle?: MarkerCircle | undefined;
  popup?: ReactNode;
  /** Ordre entre marcadors. MapLibre l'aplica com a z-index absolut: no ha de superar els controls de la UI (z-990). */
  zIndex?: number | undefined;
  onClick?: (() => void) | undefined;
  onDragEnd?: ((position: LatLon) => void) | undefined;
};

type ShapeStyle = {
  fillColor?: string | undefined;
  fillOpacity?: number | undefined;
  color?: string | undefined;
  weight?: number | undefined;
  opacity?: number | undefined;
  dashArray?: string | undefined;
};

export type MapPolygonSpec = {
  id: string;
  geometry: Polygon | MultiPolygon;
  style: ShapeStyle;
};

export type MapPolylineSpec = {
  id: string;
  coordinates: [number, number][];
  style: ShapeStyle;
  label?: { text: string } | undefined;
};

export type WmsSpec = {
  url: string;
  layers: string;
  format?: string | undefined;
  version?: string | undefined;
  transparent?: boolean | undefined;
  time?: string | undefined;
};

export type MapRasterSpec = {
  id: string;
  /** Plantilla XYZ/TMS. No s'usa si hi ha `wms`. */
  tiles?: string[] | undefined;
  scheme?: "xyz" | "tms" | undefined;
  wms?: WmsSpec | undefined;
  tileSize?: 256 | 512 | undefined;
  minZoom?: number | undefined;
  maxZoom?: number | undefined;
  opacity?: number | undefined;
  attribution?: string | undefined;
};

/** Ordre de càmera sense token; `useMapFocus` hi afegeix un token únic. */
export type FocusCommand =
  | {
      kind: "point";
      position: LatLon;
      zoom?: number;
      keepZoom?: boolean;
      insetBottom?: number;
    }
  | { kind: "bounds"; bounds: GeoBounds; padding?: number };

/** Ordre de càmera amb token únic. `insetBottom` són els píxels tapats pel bottomsheet. */
export type MapFocus = FocusCommand & { token: number };

export type MapEngineProps = {
  initialView: ViewState;
  baseRaster: MapRasterSpec | null;
  overlayRasters: MapRasterSpec[];
  polygons: MapPolygonSpec[];
  polylines: MapPolylineSpec[];
  markers: MapMarkerSpec[];
  focus?: MapFocus | null | undefined;
  terrain?: boolean | undefined;
  /** Multiplicador de l'exageració base del terreny (1.3). 2 = x2. */
  terrainExaggeration?: number | undefined;
  onMapClick?: ((position: LatLon) => void) | undefined;
  onMapContextMenu?: ((position: LatLon) => void) | undefined;
  onMapLongPress?: ((position: LatLon) => void) | undefined;
  onViewChange?: ((view: ViewState) => void) | undefined;
  /** Error irrecuperable del motor (WebGL, context perdut): cal canviar de motor. */
  onFatalError?: ((error: unknown) => void) | undefined;
};
