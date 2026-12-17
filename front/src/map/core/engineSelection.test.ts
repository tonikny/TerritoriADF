import { afterEach, describe, expect, it, vi } from "vitest";
import {
  clearLegacyEnginePreference,
  resolveEngine,
  resolveEngineDecision,
} from "./engineSelection";
import { storageKey } from "@/utils/storageKeys";

afterEach(() => {
  vi.unstubAllGlobals();
});

/** URL i fallback de sessió controlats pel test. */
function stubContext({ search = "", fallback = false } = {}) {
  vi.stubGlobal("window", { location: { search } });
  vi.stubGlobal("sessionStorage", {
    getItem: (key: string) => (key === storageKey("map_engine_fallback") && fallback ? "1" : null),
    setItem: () => {},
    removeItem: () => {},
  });
}

describe("resolveEngine", () => {
  it("amb WebGL2 tria MapLibre per defecte", () => {
    stubContext();
    expect(resolveEngine(true)).toBe("maplibre");
  });

  it("sense WebGL2 cau a Leaflet", () => {
    stubContext();
    expect(resolveEngine(false)).toBe("leaflet");
  });

  it("respecta el ?engine=leaflet de la URL", () => {
    stubContext({ search: "?engine=leaflet" });
    expect(resolveEngine(true)).toBe("leaflet");
  });

  it("permet forçar MapLibre amb ?engine=maplibre si hi ha WebGL2", () => {
    stubContext({ search: "?engine=maplibre" });
    expect(resolveEngine(true)).toBe("maplibre");
  });

  it("ignora una preferència antiga de localStorage", () => {
    stubContext();
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => (key === storageKey("map_engine") ? "leaflet" : null),
    });
    expect(resolveEngine(true)).toBe("maplibre");
  });

  it("esborra la clau antiga de preferència de localStorage", () => {
    const removeItem = vi.fn();
    vi.stubGlobal("localStorage", { removeItem });
    clearLegacyEnginePreference();
    expect(removeItem).toHaveBeenCalledWith(storageKey("map_engine"));
  });

  it("diu el motiu de la decisió per poder-lo comptar", () => {
    stubContext();
    expect(resolveEngineDecision(true)).toEqual({ engine: "maplibre", reason: "webgl2" });
    expect(resolveEngineDecision(false)).toEqual({
      engine: "leaflet",
      reason: "no-webgl2",
    });

    stubContext({ search: "?engine=leaflet" });
    expect(resolveEngineDecision(true)).toEqual({
      engine: "leaflet",
      reason: "url",
    });

    stubContext({ search: "?engine=maplibre" });
    expect(resolveEngineDecision(true)).toEqual({
      engine: "maplibre",
      reason: "url",
    });
    // Demanar MapLibre sense WebGL2 cau a Leaflet i el motiu és el maquinari.
    expect(resolveEngineDecision(false)).toEqual({
      engine: "leaflet",
      reason: "no-webgl2",
    });
  });

  it("el fallback de sessió té motiu propi", () => {
    stubContext({ fallback: true });
    expect(resolveEngineDecision(true)).toEqual({
      engine: "leaflet",
      reason: "session_fallback",
    });
  });

  it("un ?engine= explícit guanya el fallback de sessió", () => {
    stubContext({ search: "?engine=maplibre", fallback: true });
    expect(resolveEngine(true)).toBe("maplibre");
  });
});
