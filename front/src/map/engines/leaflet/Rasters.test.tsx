// @vitest-environment jsdom
//
// Mapes base de l'adaptador Leaflet: tessel·les XYZ/TMS i WMS. És la mateixa
// decisió que a MapLibre (esquena, límits, opacitat i temps), expressada amb
// les props de react-leaflet.
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render } from "@testing-library/react";

import { LeafletRaster } from "./Rasters";

const captured = vi.hoisted(() => ({
  tiles: [] as Record<string, unknown>[],
  wms: [] as Record<string, unknown>[],
}));

vi.mock("react-leaflet", () => ({
  TileLayer: (props: Record<string, unknown>) => {
    captured.tiles.push(props);
    return <div data-testid="tile" />;
  },
  WMSTileLayer: (props: Record<string, unknown>) => {
    captured.wms.push(props);
    return <div data-testid="wms" />;
  },
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  captured.tiles = [];
  captured.wms = [];
});

describe("LeafletRaster", () => {
  it("una font XYZ posa els valors per defecte de Leaflet", () => {
    render(<LeafletRaster spec={{ id: "osm", tiles: ["/tiles/osm/{z}/{x}/{y}.png"] }} />);

    expect(captured.tiles[0]).toMatchObject({
      url: "/tiles/osm/{z}/{x}/{y}.png",
      opacity: 1,
      maxZoom: 19,
      maxNativeZoom: 19,
      tms: false,
      tileSize: 256,
    });
    expect(captured.tiles[0]?.minZoom).toBeUndefined();
  });

  it("passa esquena TMS, límits, mida i atribució", () => {
    render(
      <LeafletRaster
        spec={{
          id: "ign",
          tiles: ["/tiles/ign/{z}/{x}/{y}.jpeg"],
          scheme: "tms",
          tileSize: 512,
          minZoom: 6,
          maxZoom: 17,
          opacity: 0.5,
          attribution: "© IGN",
        }}
      />,
    );

    expect(captured.tiles[0]).toMatchObject({
      tms: true,
      tileSize: 512,
      minZoom: 6,
      maxZoom: 17,
      maxNativeZoom: 17,
      opacity: 0.5,
      attribution: "© IGN",
    });
  });

  it("un WMS passa capa, format i transparència per defecte", () => {
    render(
      <LeafletRaster
        spec={{ id: "wms", wms: { url: "https://exemple/wms", layers: "ortofoto" } }}
      />,
    );

    expect(captured.tiles).toHaveLength(0);
    expect(captured.wms[0]).toMatchObject({
      url: "https://exemple/wms",
      layers: "ortofoto",
      format: "image/png",
      version: "1.1.1",
      transparent: true,
      opacity: 1,
    });
    expect(captured.wms[0]).not.toHaveProperty("time");
  });

  it("el WMS respecta les opcions i només envia el temps si n'hi ha", () => {
    render(
      <LeafletRaster
        spec={{
          id: "wms",
          opacity: 0.4,
          attribution: "© ICGC",
          maxZoom: 16,
          wms: {
            url: "https://exemple/wms",
            layers: "ortofoto",
            format: "image/jpeg",
            version: "1.3.0",
            transparent: false,
            time: "2026-01-01",
          },
        }}
      />,
    );

    expect(captured.wms[0]).toMatchObject({
      format: "image/jpeg",
      version: "1.3.0",
      transparent: false,
      time: "2026-01-01",
      opacity: 0.4,
      attribution: "© ICGC",
      maxZoom: 16,
    });
  });
});
