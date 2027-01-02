// @vitest-environment jsdom
//
// Adaptador MapLibre: la càmera, l'ordre de capes, els esdeveniments i la
// decisió d'error fatal. El mapa real necessita WebGL; aquí es dobla el mapa
// natiu i es comprova el que decideix l'adaptador, que és el que pot trencar
// coses encara que el navegador pinti bé.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render } from "@testing-library/react";
import { toEngineZoom, toNeutralZoom } from "@/map/core/zoom";
import type { MapEngineProps } from "@/map/core/types";

import MaplibreMapEngine from "./MapEngine";

type Native = ReturnType<typeof makeNative>["native"];

const mapState = vi.hoisted(() => ({
  current: null as { getMap: () => unknown } | null,
}));
const mapProps = vi.hoisted(() => ({ value: null as Record<string, unknown> | null }));

vi.mock("@vis.gl/react-maplibre", () => ({
  default: (props: Record<string, unknown> & { children?: unknown }) => {
    mapProps.value = props;
    return <div data-map>{props.children as never}</div>;
  },
  NavigationControl: () => <div data-nav />,
  useMap: () => ({ current: mapState.current }),
  Marker: () => <div data-marker />,
  Popup: () => <div data-popup />,
  Source: () => <div data-source />,
  Layer: () => <div data-layer />,
}));
vi.mock("maplibre-gl", () => ({}));
vi.mock("./setup", () => ({}));

function makeNative(options: { loaded?: boolean; pitch?: number; layers?: string[] } = {}) {
  const listeners = new Map<string, ((event: unknown) => void)[]>();
  const canvas = document.createElement("div");
  const native = {
    fitBounds: vi.fn(),
    flyTo: vi.fn(),
    jumpTo: vi.fn(),
    isMoving: vi.fn(() => false),
    getContainer: vi.fn(() => canvas),
    project: vi.fn(() => ({ x: 0, y: 0 })),
    calculateAnchoredCameraOptions: vi.fn(() => ({ center: [0, 0], zoom: 11 })),
    getZoom: vi.fn(() => 11),
    loaded: vi.fn(() => options.loaded ?? true),
    on: vi.fn((type: string, handler: (event: unknown) => void) => {
      listeners.set(type, [...(listeners.get(type) ?? []), handler]);
    }),
    off: vi.fn((type: string, listener: (event: unknown) => void) => {
      listeners.set(
        type,
        (listeners.get(type) ?? []).filter((current) => current !== listener),
      );
    }),
    once: vi.fn(),
    getCenter: vi.fn(() => ({ lat: 42, lng: 1.5 })),
    getPitch: vi.fn(() => options.pitch ?? 0),
    getBearing: vi.fn(() => 12),
    setMaxPitch: vi.fn(),
    setPitch: vi.fn(),
    isStyleLoaded: vi.fn(() => true),
    getStyle: vi.fn(() => ({
      layers: (options.layers ?? []).map((id) => ({ id })),
    })),
    getLayer: vi.fn(() => ({ id: "x" })),
    moveLayer: vi.fn(),
    getCanvasContainer: () => canvas,
    unproject: vi.fn(([x, y]: [number, number]) => ({ lat: y / 10, lng: x / 10 })),
    getSource: vi.fn(),
    addSource: vi.fn(),
    addLayer: vi.fn(),
    removeSource: vi.fn(),
    removeLayer: vi.fn(),
    setTerrain: vi.fn(),
    easeTo: vi.fn(),
  };
  mapState.current = { getMap: () => native };
  return { native, listeners, canvas };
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

function handler(native: Native, type: string) {
  return native.on.mock.calls.filter(([name]) => name === type).at(-1)?.[1];
}

beforeEach(() => {
  // jsdom no sap quin element hi ha sota un punt; la pulsació llarga ho consulta.
  Object.defineProperty(document, "elementFromPoint", {
    configurable: true,
    value: () => null,
  });
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
    callback(0);
    return 1;
  });
  vi.stubGlobal("cancelAnimationFrame", () => undefined);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
  document.body.innerHTML = "";
  mapState.current = null;
  mapProps.value = null;
});

describe("MaplibreMapEngine", () => {
  const raster = { id: "osm", tiles: ["/tiles/osm/{z}/{x}/{y}.png"] };
  const polygon = {
    id: "1",
    geometry: { type: "Polygon" as const, coordinates: [] },
    style: {},
  };

  it("converteix la vista inicial i bloqueja el pitch sense relleu", () => {
    makeNative();
    render(<MaplibreMapEngine {...props()} />);

    const view = mapProps.value?.initialViewState as Record<string, number>;
    expect(view.zoom).toBe(toEngineZoom(10));
    expect(view).toMatchObject({ latitude: 42.1, longitude: 1.8, pitch: 0, bearing: 0 });
    expect(mapProps.value?.maxPitch).toBe(0);
  });

  it("amb relleu el pitch pot arribar a 85", () => {
    const { native } = makeNative({ pitch: 40 });
    render(<MaplibreMapEngine {...props({ terrain: true })} />);

    expect(mapProps.value?.maxPitch).toBe(85);
    expect(native.setMaxPitch).toHaveBeenCalledWith(85);
  });

  it("sense relleu torna el pitch a 0 si havia quedat inclinat", () => {
    const { native } = makeNative({ pitch: 40 });
    render(<MaplibreMapEngine {...props({ terrain: false })} />);

    expect(native.setPitch).toHaveBeenCalledWith(0);
  });

  it("un focus de límits encaixa el mapa amb el padding", () => {
    const { native } = makeNative();
    const focus = {
      kind: "bounds" as const,
      bounds: { south: 1, west: 2, north: 3, east: 4 },
      padding: 30,
      token: 1,
    };
    render(<MaplibreMapEngine {...props({ focus })} />);

    expect(native.fitBounds).toHaveBeenCalledWith(
      [
        [2, 1],
        [4, 3],
      ],
      { padding: 30, animate: false },
    );
  });

  it("un focus de punt converteix el zoom i respecta l'offset del full", () => {
    const { native } = makeNative();
    const focus = {
      kind: "point" as const,
      position: { lat: 42.1, lon: 1.8 },
      zoom: 12,
      insetBottom: 200,
      token: 2,
    };
    render(<MaplibreMapEngine {...props({ focus })} />);

    expect(native.flyTo).toHaveBeenCalledWith({
      center: [1.8, 42.1],
      zoom: toEngineZoom(12),
      offset: [0, -100],
      animate: true,
      duration: 1200,
    });
  });

  it("un focus de punt amb keepZoom conserva el zoom del mapa", () => {
    const { native } = makeNative();
    const focus = {
      kind: "point" as const,
      position: { lat: 1, lon: 2 },
      keepZoom: true,
      token: 9,
    };
    render(<MaplibreMapEngine {...props({ focus })} />);

    expect(native.flyTo).toHaveBeenCalledWith(
      expect.objectContaining({ zoom: native.getZoom(), offset: [0, 0] }),
    );
  });

  it("si el mapa encara no ha carregat, repeteix el focus en carregar-se", () => {
    const { native } = makeNative({ loaded: false });
    const focus = { kind: "point" as const, position: { lat: 1, lon: 2 }, token: 3 };
    render(<MaplibreMapEngine {...props({ focus })} />);

    expect(native.flyTo).toHaveBeenCalledTimes(1);
    expect(native.once).toHaveBeenCalledWith("load", expect.any(Function));
  });

  it("en tancar el bottomsheet no mou el mapa", async () => {
    const sheet = document.body.appendChild(document.createElement("div"));
    sheet.setAttribute("data-bottom-sheet", "open");
    const { native, listeners, canvas } = makeNative();
    Object.defineProperty(canvas, "clientWidth", { configurable: true, value: 400 });
    Object.defineProperty(canvas, "clientHeight", { configurable: true, value: 800 });
    native.project.mockReturnValue({ x: 0, y: 0 });
    // El `jumpTo` real emet `moveend` de manera síncrona: el bucle no hi ha de reentrar.
    native.jumpTo.mockImplementation(() => listeners.get("moveend")?.forEach((fn) => fn({})));
    const focus = {
      kind: "point" as const,
      position: { lat: 42.1, lon: 1.8 },
      zoom: 12,
      insetBottom: 200,
      token: 2,
    };
    render(<MaplibreMapEngine {...props({ focus })} />);

    act(() => (listeners.get("moveend") ?? []).forEach((listener) => listener({})));
    const cameras = [native.jumpTo, native.flyTo, native.easeTo, native.fitBounds];
    const beforeClose = cameras.map((fn) => fn.mock.calls.length);

    act(() => sheet.setAttribute("data-bottom-sheet", "closed"));
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)));

    expect(cameras.map((fn) => fn.mock.calls.length)).toEqual(beforeClose);
    expect(native.off).toHaveBeenCalledWith("moveend", expect.any(Function));
    expect(native.off).toHaveBeenCalledWith("idle", expect.any(Function));
  });

  it("informa la vista amb la convenció neutral", () => {
    const { native } = makeNative();
    const onViewChange = vi.fn();
    render(<MaplibreMapEngine {...props({ onViewChange })} />);

    act(() => handler(native, "moveend")?.({}));

    expect(onViewChange).toHaveBeenCalledWith({
      center: { lat: 42, lon: 1.5 },
      zoom: toNeutralZoom(11),
      pitch: 0,
      bearing: 12,
    });
  });

  it("un clic sobre un marcador no és un clic del mapa", () => {
    const { native } = makeNative();
    const onMapClick = vi.fn();
    render(<MaplibreMapEngine {...props({ onMapClick })} />);

    const marker = document.createElement("div");
    marker.className = "maplibregl-marker";
    const child = document.createElement("span");
    marker.append(child);

    act(() => {
      handler(
        native,
        "click",
      )?.({
        originalEvent: { target: child },
        lngLat: { lat: 42, lng: 1 },
      });
    });
    expect(onMapClick).not.toHaveBeenCalled();

    act(() => {
      handler(native, "click")?.({ lngLat: { lat: 42, lng: 1 } });
    });
    expect(onMapClick).toHaveBeenCalledWith({ lat: 42, lon: 1 });
  });

  it("el menú contextual atura el del navegador i dona la posició", () => {
    const { native } = makeNative();
    const onMapContextMenu = vi.fn();
    const preventDefault = vi.fn();
    render(<MaplibreMapEngine {...props({ onMapContextMenu })} />);

    act(() => {
      handler(
        native,
        "contextmenu",
      )?.({
        originalEvent: { preventDefault },
        lngLat: { lat: 42, lng: 1 },
      });
    });

    expect(preventDefault).toHaveBeenCalled();
    expect(onMapContextMenu).toHaveBeenCalledWith({ lat: 42, lon: 1 });
  });

  it("la pulsació llarga dona la posició del dit", () => {
    vi.useFakeTimers();
    const { canvas } = makeNative();
    const onMapLongPress = vi.fn();
    render(<MaplibreMapEngine {...props({ onMapLongPress })} />);

    const touch = new Event("touchstart");
    Object.defineProperty(touch, "touches", { value: [{ clientX: 20, clientY: 30 }] });
    act(() => {
      canvas.dispatchEvent(touch);
      vi.advanceTimersByTime(800);
    });

    expect(onMapLongPress).toHaveBeenCalledWith({ lat: 3, lon: 2 });
  });

  it("posa les capes en ordre quan el mapa les ha desordenat", () => {
    const { native } = makeNative({
      layers: ["polygon-1-fill", "raster-osm", "polygon-1-line"],
    });
    render(<MaplibreMapEngine {...props({ baseRaster: raster, polygons: [polygon] })} />);

    expect(native.moveLayer).toHaveBeenCalledWith("raster-osm");
    expect(native.moveLayer.mock.calls.map(([id]) => String(id))).toEqual([
      "raster-osm",
      "polygon-1-fill",
      "polygon-1-line",
    ]);
  });

  it("mentre l'estil no ha carregat no toca l'ordre", () => {
    const { native } = makeNative({
      layers: ["polygon-1-fill", "raster-osm"],
    });
    native.isStyleLoaded.mockReturnValue(false);
    render(<MaplibreMapEngine {...props({ baseRaster: raster })} />);

    expect(native.moveLayer).not.toHaveBeenCalled();
  });

  it("si les capes ja són en ordre, no les mou", () => {
    const { native } = makeNative({
      layers: ["raster-osm", "polygon-1-fill", "polygon-1-line"],
    });
    render(<MaplibreMapEngine {...props({ baseRaster: raster, polygons: [polygon] })} />);

    expect(native.moveLayer).not.toHaveBeenCalled();
  });

  it.each([
    [
      "una tessel·la de terreny que falta",
      { url: "/tiles/icgc-terrain/10/1/2.png", status: 404 },
      false,
    ],
    ["un error de WebGL", new Error("WebGL context lost"), true],
    ["un error de xarxa", new Error("Failed to fetch"), false],
  ])("classifica els errors del mapa: %s", (_name, error: unknown, fatal: boolean) => {
    makeNative();
    const onFatalError = vi.fn();
    render(<MaplibreMapEngine {...props({ onFatalError })} />);

    const onError = mapProps.value?.onError as (event: { error?: unknown }) => void;
    onError({ error });

    expect(onFatalError.mock.calls).toEqual(fatal ? [[error]] : []);
  });
});
