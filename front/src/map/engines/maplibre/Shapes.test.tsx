// @vitest-environment jsdom
//
// Límits i rutes de l'adaptador MapLibre: quan cal omplir, quan només vorejar i
// com es tradueix un `dashArray` de text. Un valor mal llegit aquí deixa una
// frontera invisible o una línia sòlida on hauria de ser discontínua.
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import type { MapPolygonSpec, MapPolylineSpec } from "@/map/core/types";

import { MaplibrePolygon, MaplibrePolyline } from "./Shapes";

const captured = vi.hoisted(() => ({
  sources: [] as Record<string, unknown>[],
  layers: [] as Record<string, unknown>[],
  popups: [] as Record<string, unknown>[],
}));

vi.mock("@vis.gl/react-maplibre", () => ({
  Source: (props: Record<string, unknown> & { children?: unknown }) => {
    captured.sources.push(props);
    return <div>{props.children as never}</div>;
  },
  Layer: (props: Record<string, unknown>) => {
    captured.layers.push(props);
    return <div />;
  },
  Popup: (props: Record<string, unknown> & { children?: unknown }) => {
    captured.popups.push(props);
    return <div>{props.children as never}</div>;
  },
}));

const POLYGON: MapPolygonSpec = {
  id: "adf-278",
  geometry: {
    type: "Polygon",
    coordinates: [
      [
        [0, 0],
        [0, 1],
        [1, 1],
        [0, 0],
      ],
    ],
  },
  style: {},
};

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  captured.sources = [];
  captured.layers = [];
  captured.popups = [];
});

describe("MaplibrePolygon", () => {
  it("sense ompliment ni gruix només crea la font", () => {
    render(<MaplibrePolygon spec={POLYGON} />);

    expect(captured.sources.at(-1)).toMatchObject({ id: "polygon-adf-278", type: "geojson" });
    expect(captured.layers).toHaveLength(0);
  });

  it("amb ompliment i vora crea les dues capes amb valors per defecte", () => {
    render(<MaplibrePolygon spec={{ ...POLYGON, style: { fillOpacity: 0.2, weight: 2 } }} />);

    expect(captured.layers.map((layer) => layer.id)).toEqual([
      "polygon-adf-278-fill",
      "polygon-adf-278-line",
    ]);
    expect(captured.layers[0]?.paint).toEqual({
      "fill-color": "#000000",
      "fill-opacity": 0.2,
    });
    expect(captured.layers[1]?.paint).toEqual({
      "line-color": "#014a1e",
      "line-width": 2,
      "line-opacity": 1,
    });
  });

  it("la vora discontínua passa a una llista de números", () => {
    render(
      <MaplibrePolygon
        spec={{
          ...POLYGON,
          style: { weight: 3, dashArray: "6, 4", color: "#f00", opacity: 0.5 },
        }}
      />,
    );

    expect(captured.layers.at(-1)?.paint).toMatchObject({
      "line-color": "#f00",
      "line-width": 3,
      "line-opacity": 0.5,
      "line-dasharray": [6, 4],
    });
  });
});

function polyline(overrides: Partial<MapPolylineSpec> = {}): MapPolylineSpec {
  return {
    id: "ruta-1",
    coordinates: [
      [0, 0],
      [1, 1],
      [2, 2],
    ],
    style: {},
    ...overrides,
  };
}

describe("MaplibrePolyline", () => {
  it("dibuixa la línia en geojson amb els extrems rodons", () => {
    render(<MaplibrePolyline spec={polyline()} />);

    expect(captured.sources.at(-1)).toMatchObject({
      id: "polyline-ruta-1",
      type: "geojson",
      data: {
        type: "Feature",
        geometry: { type: "LineString", coordinates: polyline().coordinates },
      },
    });
    expect(captured.layers.at(-1)).toMatchObject({
      id: "polyline-ruta-1",
      type: "line",
      layout: { "line-cap": "round", "line-join": "round" },
    });
  });

  it("posa l'etiqueta al punt del mig", () => {
    render(<MaplibrePolyline spec={polyline({ label: { text: "Ruta 12" } })} />);

    expect(captured.popups).toHaveLength(1);
    expect(captured.popups[0]).toMatchObject({
      longitude: 1,
      latitude: 1,
      anchor: "bottom",
      closeButton: false,
      closeOnClick: false,
    });
    expect(screen.getByText("Ruta 12")).toBeTruthy();
  });

  it("sense coordenades no hi ha etiqueta encara que en demanin", () => {
    render(<MaplibrePolyline spec={polyline({ coordinates: [], label: { text: "Buid" } })} />);

    expect(captured.popups).toHaveLength(0);
    expect(screen.queryByText("Buid")).toBeNull();
  });

  it("un dashArray trencat no deixa la línia sense vora", () => {
    render(<MaplibrePolyline spec={polyline({ style: { dashArray: "6 x 4" } })} />);

    expect(captured.layers.at(-1)?.paint).toMatchObject({ "line-dasharray": [6, 4] });
  });
});
