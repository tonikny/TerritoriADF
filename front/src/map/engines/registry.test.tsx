// @vitest-environment jsdom
//
// Registre dels motors: els loaders dinàmics resolen l'adaptador de cada
// motor i els components lazy el munten sense que la resta de l'app hagi de
// conèixer Leaflet ni MapLibre.
import { Suspense } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import type { MapEngineProps } from "@/map/core/types";

import { ENGINE_COMPONENTS, ENGINE_LOADERS } from "./registry";

vi.mock("./leaflet/MapEngine", () => ({
  default: () => <div>leaflet</div>,
}));
vi.mock("./maplibre/MapEngine", () => ({
  default: () => <div>maplibre</div>,
}));

const PROPS: MapEngineProps = {
  initialView: { center: { lat: 42.1, lon: 1.8 }, zoom: 10 },
  baseRaster: null,
  overlayRasters: [],
  polygons: [],
  polylines: [],
  markers: [],
};

afterEach(() => {
  cleanup();
});

describe("ENGINE_LOADERS", () => {
  it("carrega l'adaptador de cada motor", async () => {
    expect(Object.keys(ENGINE_LOADERS).sort()).toEqual(["leaflet", "maplibre"]);

    const leaflet = await ENGINE_LOADERS.leaflet();
    const maplibre = await ENGINE_LOADERS.maplibre();

    expect(typeof leaflet.default).toBe("function");
    expect(typeof maplibre.default).toBe("function");
    expect(leaflet.default).not.toBe(maplibre.default);
  });
});

describe("ENGINE_COMPONENTS", () => {
  it("munta l'adaptador corresponent a cada motor", async () => {
    render(
      <Suspense fallback={<p>carregant</p>}>
        <ENGINE_COMPONENTS.leaflet {...PROPS} />
        <ENGINE_COMPONENTS.maplibre {...PROPS} />
      </Suspense>,
    );

    expect(await screen.findByText("leaflet")).toBeTruthy();
    expect(await screen.findByText("maplibre")).toBeTruthy();
  });
});
