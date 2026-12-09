// @vitest-environment jsdom
//
// L'error fatal del motor ha d'arribar a les dues canonades: el comptador de
// Leaflet (`failure`) i la canonada d'errors del navegador amb la pila, que és
// el que diu la causa real.
import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const { reportEngineUsage, reportClientError, initialEngine } = vi.hoisted(() => ({
  reportEngineUsage: vi.fn(),
  reportClientError: vi.fn(),
  initialEngine: { current: "maplibre" as "maplibre" | "leaflet" },
}));

vi.mock("@/map/core/engineUsage", () => ({ reportEngineUsage }));
vi.mock("@/shared/errors/clientErrorReporter", () => ({ reportClientError }));
vi.mock("@/map/core/engineSelection", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  resolveEngine: () => initialEngine.current,
}));

import { useMapEngine } from "./useMapEngine";

afterEach(() => {
  vi.clearAllMocks();
  initialEngine.current = "maplibre";
});

function mountEngine() {
  return renderHook(() => useMapEngine({ view: null, requestFocus: vi.fn(), clearFocus: vi.fn() }));
}

describe("useMapEngine", () => {
  it("canvia a Leaflet i informa el cas de failure si venia de MapLibre", () => {
    const { result } = mountEngine();

    act(() => {
      result.current.handleFatalError(new Error("context lost"));
    });

    expect(result.current.engine).toBe("leaflet");
    expect(reportEngineUsage).toHaveBeenCalledWith({ engine: "leaflet", reason: "failure" });
  });

  it("envia l'error a la canonada del navegador amb la pila", () => {
    const { result } = mountEngine();
    const error = new TypeError("WebGL context lost");

    act(() => {
      result.current.handleFatalError(error);
    });

    expect(reportClientError).toHaveBeenCalledWith(
      "boundary",
      expect.objectContaining({
        message: "Motor de mapa: WebGL context lost",
        stack: error.stack,
      }),
    );
  });

  it("una caiguda de Leaflet no compta failure, però sí que s'informa", () => {
    initialEngine.current = "leaflet";
    const { result } = mountEngine();

    act(() => {
      result.current.handleFatalError(new Error("boom"));
    });

    expect(reportEngineUsage).not.toHaveBeenCalled();
    expect(reportClientError).toHaveBeenCalledTimes(1);
    expect(result.current.engine).toBe("leaflet");
  });
});
