// @vitest-environment jsdom
//
// Mapes base de l'adaptador MapLibre: tessel·les XYZ i WMS. L'URL del WMS és la
// part que més es trenca (paràmetres, versió, `bbox` i `time`), i aquí es
// comprova sencera.
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render } from "@testing-library/react";
import type { MapRasterSpec } from "@/map/core/types";

import { MaplibreRaster } from "./Rasters";

const captured = vi.hoisted(() => ({
  sources: [] as Record<string, unknown>[],
  layers: [] as Record<string, unknown>[],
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
}));

function reset() {
  captured.sources = [];
  captured.layers = [];
}

function lastSource() {
  return captured.sources.at(-1) ?? {};
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  reset();
});

describe("MaplibreRaster", () => {
  it("una font XYZ porta les tessel·les i la mida per defecte", () => {
    const spec: MapRasterSpec = { id: "osm", tiles: ["/tiles/osm/{z}/{x}/{y}.png"] };
    render(<MaplibreRaster spec={spec} />);

    expect(lastSource()).toMatchObject({
      id: "raster-osm",
      type: "raster",
      tiles: ["/tiles/osm/{z}/{x}/{y}.png"],
      tileSize: 256,
    });
    expect(captured.layers.at(-1)).toMatchObject({
      id: "raster-osm",
      type: "raster",
      paint: { "raster-opacity": 1 },
    });
  });

  it("passa esquena, límits, atribució i opacitat quan hi són", () => {
    render(
      <MaplibreRaster
        spec={{
          id: "ign",
          tiles: ["/tiles/ign/{z}/{x}/{y}.jpeg"],
          scheme: "tms",
          tileSize: 512,
          minZoom: 6,
          maxZoom: 18,
          attribution: "© IGN",
          opacity: 0.6,
        }}
      />,
    );

    expect(lastSource()).toMatchObject({
      scheme: "tms",
      tileSize: 512,
      minzoom: 6,
      maxzoom: 18,
      attribution: "© IGN",
    });
    expect(captured.layers.at(-1)?.paint).toEqual({ "raster-opacity": 0.6 });
  });

  it("no envia camps opcionals buits al mapa", () => {
    render(<MaplibreRaster spec={{ id: "osm", tiles: ["/tiles/osm/{z}/{x}/{y}.png"] }} />);

    const source = lastSource();
    expect(source).not.toHaveProperty("scheme");
    expect(source).not.toHaveProperty("minzoom");
    expect(source).not.toHaveProperty("maxzoom");
    expect(source).not.toHaveProperty("attribution");
  });

  it("un WMS genera l'URL de GetMap en EPSG:3857", () => {
    render(
      <MaplibreRaster
        spec={{
          id: "wms",
          wms: { url: "https://exemple/wms", layers: "ortofoto" },
          scheme: "tms",
        }}
      />,
    );

    const source = lastSource();
    const url = String((source.tiles as string[])[0]);
    expect(source).toMatchObject({ scheme: "xyz" });
    expect(url.startsWith("https://exemple/wms?")).toBe(true);
    expect(url).toContain("service=WMS");
    expect(url).toContain("request=GetMap");
    expect(url).toContain("version=1.1.1");
    expect(url).toContain("layers=ortofoto");
    expect(url).toContain("format=image%2Fpng");
    expect(url).toContain("transparent=true");
    expect(url).toContain("srs=EPSG%3A3857");
    expect(url).toContain("&bbox={bbox-epsg-3857}");
    expect(url).not.toContain("&time=");
  });

  it("el WMS respecta versió, format, transparència i temps", () => {
    render(
      <MaplibreRaster
        spec={{
          id: "wms",
          wms: {
            url: "https://exemple/wms",
            layers: "ortofoto",
            version: "1.3.0",
            format: "image/jpeg",
            transparent: false,
            time: "2026-01-01T00:00:00Z",
          },
        }}
      />,
    );

    const url = String((lastSource().tiles as string[])[0]);
    expect(url).toContain("version=1.3.0");
    expect(url).toContain("format=image%2Fjpeg");
    expect(url).toContain("transparent=false");
    expect(url).toContain("&time=2026-01-01T00%3A00%3A00Z");
  });
});
