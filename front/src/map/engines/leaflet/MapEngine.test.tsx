// @vitest-environment jsdom
//
// Adaptador Leaflet: la càmera, el reajustament quan canvia la mida i l'informe
// de la vista. El contenidor de Leaflet es dobla perquè jsdom no té píxels; el
// que es prova és el que l'adaptador decideix, que és el mateix contracte que
// compleix MapLibre.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render } from "@testing-library/react";
import type { ReactNode } from "react";
import type { MapEngineProps } from "@/map/core/types";

import LeafletMapEngine from "./MapEngine";

const mapState = vi.hoisted(() => ({ current: null as unknown }));

vi.mock("leaflet", () => ({
  default: {
    // Els punts de Leaflet se sumen per desplaçar la càmera.
    point: (x: number, y: number) => ({
      x,
      y,
      add: (other: { x: number; y: number }) => ({ x: x + other.x, y: y + other.y }),
    }),
  },
}));

vi.mock("react-leaflet", () => ({
  MapContainer: ({ children }: { children?: ReactNode }) => <div data-map>{children}</div>,
  useMap: () => mapState.current,
  Circle: () => <div data-circle />,
  Marker: () => <div data-marker />,
  Popup: () => <div data-popup />,
}));

vi.mock("./Markers", () => ({
  LeafletMarker: ({ spec }: { spec: { id: string } }) => (
    <div data-testid="marker" data-id={spec.id} />
  ),
}));
vi.mock("./Rasters", () => ({
  LeafletRaster: ({ spec }: { spec: { id: string } }) => (
    <div data-testid="raster" data-id={spec.id} />
  ),
}));
vi.mock("./Shapes", () => ({
  LeafletPolygon: ({ spec }: { spec: { id: string } }) => (
    <div data-testid="polygon" data-id={spec.id} />
  ),
  LeafletPolyline: ({ spec }: { spec: { id: string } }) => (
    <div data-testid="polyline" data-id={spec.id} />
  ),
}));

function makeMap(options: { zoom?: number } = {}) {
  const listeners = new Map<string, ((event: unknown) => void)[]>();
  const container = document.createElement("div");
  const map = {
    getContainer: () => container,
    invalidateSize: vi.fn(),
    getCenter: () => ({ lat: 42, lng: 1.5 }),
    getZoom: () => options.zoom ?? 10,
    on: (type: string, handler: (event: unknown) => void) => {
      listeners.set(type, [...(listeners.get(type) ?? []), handler]);
    },
    off: vi.fn(),
    whenReady: (callback: () => void) => callback(),
    fitBounds: vi.fn(),
    flyTo: vi.fn(),
    project: vi.fn(() => ({
      x: 100,
      y: 200,
      add: (other: { x: number; y: number }) => ({ x: 100 + other.x, y: 200 + other.y }),
    })),
    unproject: vi.fn(() => ({ lat: 42.2, lng: 1.9 })),
  };
  mapState.current = map;
  return { map, listeners };
}

function props(overrides: Partial<MapEngineProps> = {}): MapEngineProps {
  return {
    initialView: { center: { lat: 42.1, lon: 1.8 }, zoom: 10 },
    baseRaster: null,
    overlayRasters: [],
    polygons: [],
    polylines: [],
    markers: [],
    ...overrides,
  };
}

const observers = vi.hoisted(() => ({ callbacks: [] as ResizeObserverCallback[] }));

beforeEach(() => {
  observers.callbacks = [];
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(callback: ResizeObserverCallback) {
        observers.callbacks.push(callback);
      }
      observe = vi.fn();
      disconnect = vi.fn();
    },
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
  vi.useRealTimers();
  mapState.current = null;
});

describe("LeafletMapEngine", () => {
  it("munta les capes que rep, en el seu ordre", () => {
    makeMap();
    render(
      <LeafletMapEngine
        {...props({
          baseRaster: { id: "osm", tiles: ["/tiles/osm/{z}/{x}/{y}.png"] },
          overlayRasters: [{ id: "orto", tiles: ["/tiles/ign-orto/{z}/{x}/{y}.jpeg"] }],
          polygons: [{ id: "p1", geometry: { type: "Polygon", coordinates: [] }, style: {} }],
          polylines: [{ id: "l1", coordinates: [], style: {} }],
          markers: [
            {
              id: "m1",
              position: { lat: 1, lon: 2 },
              icon: { kind: "html", html: "", size: [1, 1], anchor: [0, 0] },
            },
          ],
        })}
      />,
    );

    expect(document.querySelectorAll("[data-testid='raster']")).toHaveLength(2);
    expect(document.querySelector("[data-testid='polygon']")?.getAttribute("data-id")).toBe("p1");
    expect(document.querySelector("[data-testid='polyline']")?.getAttribute("data-id")).toBe("l1");
    expect(document.querySelector("[data-testid='marker']")?.getAttribute("data-id")).toBe("m1");
  });

  it("reajusta la mida en muntar-se i quan canvia el contenidor", () => {
    vi.useFakeTimers();
    const { map } = makeMap();
    render(<LeafletMapEngine {...props()} />);

    act(() => {
      vi.advanceTimersByTime(200);
    });
    expect(map.invalidateSize).toHaveBeenCalledTimes(1);

    // Un canvi de mida del contenidor també l'ha de reajustar.
    act(() => {
      for (const callback of observers.callbacks) {
        callback([], {} as ResizeObserver);
      }
    });
    expect(map.invalidateSize).toHaveBeenCalledTimes(2);
  });

  it("informa la vista en moure's i en fer zoom", () => {
    const { listeners } = makeMap({ zoom: 11 });
    const onViewChange = vi.fn();
    render(<LeafletMapEngine {...props({ onViewChange })} />);

    act(() => {
      for (const handler of listeners.get("moveend") ?? []) {
        handler({});
      }
    });

    expect(onViewChange).toHaveBeenCalledWith({ center: { lat: 42, lon: 1.5 }, zoom: 11 });
  });

  it("un focus de límits encaixa el mapa amb el padding", () => {
    const { map } = makeMap();
    render(
      <LeafletMapEngine
        {...props({
          focus: {
            kind: "bounds",
            bounds: { south: 1, west: 2, north: 3, east: 4 },
            padding: 30,
            token: 1,
          },
        })}
      />,
    );

    expect(map.fitBounds).toHaveBeenCalledWith(
      [
        [1, 2],
        [3, 4],
      ],
      { padding: [30, 30], animate: false },
    );
  });

  it("un focus de punt conserva el zoom si li ho demanen", () => {
    const { map } = makeMap({ zoom: 9 });
    render(
      <LeafletMapEngine
        {...props({
          focus: { kind: "point", position: { lat: 42.1, lon: 1.8 }, keepZoom: true, token: 2 },
        })}
      />,
    );

    expect(map.flyTo).toHaveBeenCalledWith([42.1, 1.8], 9, { animate: true, duration: 1.2 });
  });

  it("amb el full obert desplaça el centre cap amunt", () => {
    const { map } = makeMap();
    render(
      <LeafletMapEngine
        {...props({
          focus: {
            kind: "point",
            position: { lat: 42.1, lon: 1.8 },
            zoom: 12,
            insetBottom: 200,
            token: 3,
          },
        })}
      />,
    );

    // Projecta el punt, baixa 100 px (la meitat del full) i el torna a coordenades.
    expect(map.project).toHaveBeenCalledWith([42.1, 1.8], 12);
    expect(map.unproject).toHaveBeenCalledWith({ x: 100, y: 300 }, 12);
    expect(map.flyTo).toHaveBeenCalledWith({ lat: 42.2, lng: 1.9 }, 12, {
      animate: true,
      duration: 1.2,
    });
  });
});
