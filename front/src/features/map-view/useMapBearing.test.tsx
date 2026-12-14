// @vitest-environment jsdom
//
// Mesura de rumb: el clic al mapa fixa el punt final, tancar el mode l'esborra
// i el GPS s'encén i s'apaga amb l'eina, però només si no el tenia l'usuari.
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, renderHook } from "@testing-library/react";

import { useMapBearing } from "./useMapBearing";

const toastMock = vi.hoisted(() => ({ info: vi.fn(), error: vi.fn() }));
vi.mock("react-toastify", () => ({ toast: toastMock }));

const marked = { lat: 41.52, lon: 2.34 };

type Tracking = { tracking: boolean };

function setup({ tracking }: Tracking, canStartGps = true) {
  const setTrackingEnabled = vi.fn(() => canStartGps);
  const view = renderHook(
    (props: Tracking) => useMapBearing({ tracking: props.tracking, setTrackingEnabled }),
    { initialProps: { tracking } },
  );
  return { ...view, setTrackingEnabled };
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("useMapBearing", () => {
  it("fixa el punt que es marca al mapa", () => {
    const { result } = setup({ tracking: true });

    act(() => result.current.toggle());
    expect(result.current.active).toBe(true);
    expect(result.current.target).toBeNull();

    act(() => result.current.mark(marked));
    expect(result.current.target).toEqual(marked);

    // Un segon clic mou el punt, no n'afegeix cap altre.
    act(() => result.current.mark({ lat: 41.6, lon: 2.4 }));
    expect(result.current.target).toEqual({ lat: 41.6, lon: 2.4 });
  });

  it("en desactivar l'eina esborra el punt", () => {
    const { result } = setup({ tracking: true });

    act(() => result.current.toggle());
    act(() => result.current.mark(marked));
    act(() => result.current.toggle());

    expect(result.current.active).toBe(false);
    expect(result.current.target).toBeNull();
  });

  it("amb el GPS parat l'encén en activar i l'apaga en sortir", () => {
    const { result, rerender, setTrackingEnabled } = setup({ tracking: false });

    act(() => result.current.toggle());
    expect(setTrackingEnabled).toHaveBeenCalledWith(true);
    expect(result.current.active).toBe(true);

    // El seguiment arrenca i arriba la primera posició.
    rerender({ tracking: true });
    act(() => result.current.mark(marked));
    act(() => result.current.toggle());

    expect(setTrackingEnabled).toHaveBeenLastCalledWith(false);
    expect(result.current.target).toBeNull();
  });

  it("si el GPS ja estava encès, en sortir no l'apaga", () => {
    const { result, setTrackingEnabled } = setup({ tracking: true });

    act(() => result.current.toggle());
    act(() => result.current.mark(marked));
    act(() => result.current.toggle());

    expect(setTrackingEnabled).not.toHaveBeenCalled();
    expect(result.current.target).toBeNull();
  });

  it("tanca el mode si el GPS s'atura mentre es mesura", () => {
    const { result, rerender } = setup({ tracking: true });

    act(() => result.current.toggle());
    act(() => result.current.mark(marked));

    // L'usuari apaga el GPS des del botó de posició.
    rerender({ tracking: false });

    expect(result.current.active).toBe(false);
    expect(result.current.target).toBeNull();
  });

  it("no activa el mode si el navegador no pot fer GPS", () => {
    const { result } = setup({ tracking: false }, false);

    act(() => result.current.toggle());

    expect(result.current.active).toBe(false);
    expect(toastMock.info).not.toHaveBeenCalled();
  });
});
