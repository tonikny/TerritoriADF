import { afterEach, describe, expect, it, vi } from "vitest";
import { resolveEngine, resolveEngineDecision } from "./engineSelection";
import { storageKey } from "@/utils/storageKeys";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("resolveEngine", () => {
  it("amb WebGL2 tria MapLibre per defecte", () => {
    expect(resolveEngine("auto", true)).toBe("maplibre");
  });

  it("sense WebGL2 cau a Leaflet", () => {
    expect(resolveEngine("auto", false)).toBe("leaflet");
    expect(resolveEngine("maplibre", false)).toBe("leaflet");
  });

  it("respecta l'override explícit de Leaflet", () => {
    expect(resolveEngine("leaflet", true)).toBe("leaflet");
  });

  it("permet forçar MapLibre si hi ha WebGL2", () => {
    expect(resolveEngine("maplibre", true)).toBe("maplibre");
  });

  it("diu el motiu de la decisió per poder-lo comptar", () => {
    expect(resolveEngineDecision("auto", true)).toEqual({ engine: "maplibre", reason: "webgl2" });
    expect(resolveEngineDecision("auto", false)).toEqual({
      engine: "leaflet",
      reason: "no-webgl2",
    });
    expect(resolveEngineDecision("leaflet", true)).toEqual({
      engine: "leaflet",
      reason: "preference",
    });
    expect(resolveEngineDecision("maplibre", true)).toEqual({
      engine: "maplibre",
      reason: "preference",
    });
    // Demanar MapLibre sense WebGL2 cau a Leaflet i el motiu és el maquinari.
    expect(resolveEngineDecision("maplibre", false)).toEqual({
      engine: "leaflet",
      reason: "no-webgl2",
    });
  });

  it("el fallback de sessió té motiu propi", () => {
    vi.stubGlobal("window", { location: { search: "" } });
    vi.stubGlobal("sessionStorage", {
      getItem: (key: string) => (key === storageKey("map_engine_fallback") ? "1" : null),
      setItem: () => {},
      removeItem: () => {},
    });

    expect(resolveEngineDecision(undefined, true)).toEqual({
      engine: "leaflet",
      reason: "session_fallback",
    });
  });

  it("un ?engine= explícit guanya el fallback de sessió", () => {
    vi.stubGlobal("window", { location: { search: "?engine=maplibre" } });
    vi.stubGlobal("sessionStorage", {
      getItem: (key: string) => (key === storageKey("map_engine_fallback") ? "1" : null),
      setItem: () => {},
      removeItem: () => {},
    });
    expect(resolveEngine(undefined, true)).toBe("maplibre");
  });
});
