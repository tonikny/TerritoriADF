// @vitest-environment jsdom
//
// Relleu de l'adaptador MapLibre: en activar-lo ha de crear les dues fonts DEM,
// el hillshade i el terreny, i en desactivar-lo ha de deixar l'estil net. Si
// l'estil encara no és a punt, el canvi s'ha de reintentar en comptes de
// quedar-se a mitges.
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render } from "@testing-library/react";

import { MaplibreTerrain, HILLSHADE_LAYER } from "./Terrain";

const useMapMock = vi.hoisted(() => ({
  map: null as { getSource: (id: string) => unknown } | null,
}));

vi.mock("@vis.gl/react-maplibre", () => ({ useMap: () => ({ current: useMapMock.map }) }));

function makeNative(
  options: { sources?: string[]; layers?: string[]; failAddSource?: boolean } = {},
) {
  const sources = new Set(options.sources ?? []);
  const layers = new Set(options.layers ?? []);
  const onceHandlers = new Map<string, () => void>();
  const native = {
    getSource: vi.fn((id: string) => (sources.has(id) ? { id } : undefined)),
    addSource: vi.fn((id: string) => {
      if (options.failAddSource) {
        throw new Error("Style is not done loading");
      }
      sources.add(id);
    }),
    removeSource: vi.fn((id: string) => sources.delete(id)),
    getLayer: vi.fn((id: string) => (layers.has(id) ? { id } : undefined)),
    addLayer: vi.fn((layer: { id: string }) => layers.add(layer.id)),
    removeLayer: vi.fn((id: string) => layers.delete(id)),
    getStyle: vi.fn(() => ({
      layers: [{ id: "background" }, { id: "polygon-278" }, { id: "polyline-278" }],
    })),
    setTerrain: vi.fn(),
    easeTo: vi.fn(),
    once: vi.fn((type: string, handler: () => void) => onceHandlers.set(type, handler)),
    off: vi.fn((type: string) => onceHandlers.delete(type)),
  };
  useMapMock.map = { getMap: () => native } as unknown as { getSource: (id: string) => unknown };
  return { native, sources, layers, onceHandlers };
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  useMapMock.map = null;
});

describe("MaplibreTerrain", () => {
  it("en activar-lo crea les fonts, el hillshade i el terreny", () => {
    const { native } = makeNative();

    render(<MaplibreTerrain enabled />);

    expect(native.addSource).toHaveBeenCalledTimes(2);
    expect(native.addSource).toHaveBeenCalledWith(
      "terrain-dem",
      expect.objectContaining({ type: "raster-dem", encoding: "mapbox", maxzoom: 14 }),
    );
    expect(native.addSource).toHaveBeenCalledWith("hillshade-dem", expect.anything());
    // El hillshade va just abans de la primera capa de dades, no al damunt.
    expect(native.addLayer).toHaveBeenCalledWith(
      expect.objectContaining({ id: HILLSHADE_LAYER, type: "hillshade" }),
      "polygon-278",
    );
    expect(native.setTerrain).toHaveBeenCalledWith({
      source: "terrain-dem",
      exaggeration: 1.3,
    });
    expect(native.easeTo).toHaveBeenCalledWith({ pitch: 55, duration: 600 });
  });

  it("no duplica fonts ni capes que ja existeixen", () => {
    const { native } = makeNative({
      sources: ["terrain-dem", "hillshade-dem"],
      layers: [HILLSHADE_LAYER],
    });

    render(<MaplibreTerrain enabled />);

    expect(native.addSource).not.toHaveBeenCalled();
    expect(native.addLayer).not.toHaveBeenCalled();
    expect(native.setTerrain).toHaveBeenCalled();
  });

  it("l'exageració indicada multiplica la base", () => {
    const { native } = makeNative();

    render(<MaplibreTerrain enabled exaggeration={2} />);

    expect(native.setTerrain).toHaveBeenCalledWith({
      source: "terrain-dem",
      exaggeration: 2.6,
    });
  });

  it("en desactivar-lo treu el terreny, el hillshade i les fonts", () => {
    const { native, sources, layers } = makeNative({
      sources: ["terrain-dem", "hillshade-dem"],
      layers: [HILLSHADE_LAYER],
    });

    render(<MaplibreTerrain enabled={false} />);

    expect(native.setTerrain).toHaveBeenCalledWith(null);
    expect(native.removeLayer).toHaveBeenCalledWith(HILLSHADE_LAYER);
    expect(native.removeSource).toHaveBeenCalledWith("terrain-dem");
    expect(native.removeSource).toHaveBeenCalledWith("hillshade-dem");
    expect(sources.size).toBe(0);
    expect(layers.size).toBe(0);
    expect(native.easeTo).toHaveBeenCalledWith({ pitch: 0, duration: 600 });
  });

  it("si l'estil encara no és a punt, ho reintenta en carregar-se", () => {
    const { native, onceHandlers, sources } = makeNative({ failAddSource: true });

    render(<MaplibreTerrain enabled />);

    expect(native.addSource).toHaveBeenCalled();
    expect(onceHandlers.has("style.load")).toBe(true);

    // Segona passada: l'estil ja és a punt i les fonts s'hi afegeixen.
    const retry = onceHandlers.get("style.load");
    native.addSource.mockImplementation((id: string) => sources.add(id));
    retry?.();

    expect(sources.has("terrain-dem")).toBe(true);
  });
});
