// @vitest-environment jsdom
//
// Límits i rutes de l'adaptador Leaflet. El punt delicat és l'ordre de les
// coordenades: GeoJSON les porta [lon, lat] i Leaflet les vol [lat, lon].
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import type { MapPolygonSpec, MapPolylineSpec } from "@/map/core/types";

import { LeafletPolygon, LeafletPolyline } from "./Shapes";

const captured = vi.hoisted(() => ({
  geojson: [] as Record<string, unknown>[],
  polylines: [] as Record<string, unknown>[],
}));

vi.mock("react-leaflet", () => ({
  GeoJSON: (props: Record<string, unknown>) => {
    captured.geojson.push(props);
    return <div data-testid="geojson" />;
  },
  Polyline: (props: Record<string, unknown> & { children?: ReactNode }) => {
    captured.polylines.push(props);
    return <div data-testid="polyline">{props.children}</div>;
  },
  Tooltip: ({ children }: { children?: ReactNode }) => (
    <span data-testid="tooltip">{children}</span>
  ),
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
  captured.geojson = [];
  captured.polylines = [];
});

describe("LeafletPolygon", () => {
  it("embolcalla la geometria en un Feature i posa estil invisible per defecte", () => {
    render(<LeafletPolygon spec={POLYGON} />);

    const props = captured.geojson[0] ?? {};
    expect(props.data).toMatchObject({ type: "Feature", geometry: POLYGON.geometry });
    // `toStrictEqual` compta les claus amb `undefined`: el dashArray hi ha de ser.
    expect(props.style).toStrictEqual({
      fillColor: "transparent",
      fillOpacity: 0,
      color: "none",
      weight: 0,
      opacity: 1,
      dashArray: undefined,
    });
  });

  it("passa l'estil que arriba del nucli", () => {
    render(
      <LeafletPolygon
        spec={{
          ...POLYGON,
          style: {
            fillColor: "#0f0",
            fillOpacity: 0.3,
            color: "#f00",
            weight: 2,
            opacity: 0.8,
            dashArray: "4 2",
          },
        }}
      />,
    );

    expect(captured.geojson[0]?.style).toEqual({
      fillColor: "#0f0",
      fillOpacity: 0.3,
      color: "#f00",
      weight: 2,
      opacity: 0.8,
      dashArray: "4 2",
    });
  });
});

function polyline(overrides: Partial<MapPolylineSpec> = {}): MapPolylineSpec {
  return {
    id: "ruta-1",
    coordinates: [
      [2, 41],
      [3, 42],
    ],
    style: {},
    ...overrides,
  };
}

describe("LeafletPolyline", () => {
  it("inverteix les coordenades a l'ordre de Leaflet", () => {
    render(<LeafletPolyline spec={polyline()} />);

    expect(captured.polylines[0]?.positions).toEqual([
      [41, 2],
      [42, 3],
    ]);
    expect(captured.polylines[0]?.pathOptions).toStrictEqual({
      color: "#014a1e",
      weight: 4,
      opacity: 1,
      dashArray: undefined,
    });
  });

  it("respecta l'estil i afegeix l'etiqueta fixa", () => {
    render(
      <LeafletPolyline
        spec={polyline({
          style: { color: "#f00", weight: 2, opacity: 0.5, dashArray: "6 4" },
          label: { text: "Ruta 12" },
        })}
      />,
    );

    expect(captured.polylines[0]?.pathOptions).toMatchObject({
      color: "#f00",
      weight: 2,
      opacity: 0.5,
      dashArray: "6 4",
    });
    expect(screen.getByTestId("tooltip").textContent).toBe("Ruta 12");
  });

  it("sense etiqueta no dibuixa el tooltip", () => {
    render(<LeafletPolyline spec={polyline()} />);

    expect(screen.queryByTestId("tooltip")).toBeNull();
  });
});
