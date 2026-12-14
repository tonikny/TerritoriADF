// @vitest-environment jsdom
//
// Mesura de rumb: el primer clic marca l'inici i el segon el final, cada extrem
// pot ser el GPS propi, tancar el mode ho esborra sense tocar el GPS i el mateix
// gest no es compta dues vegades quan el clic arriba del marcador i del mapa.
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, renderHook } from "@testing-library/react";

import { useMapBearing } from "./useMapBearing";

const toastMock = vi.hoisted(() => ({ info: vi.fn(), success: vi.fn(), error: vi.fn() }));
vi.mock("react-toastify", () => ({ toast: toastMock }));

const me = { lat: 41.5, lon: 2.3 };
const start = { lat: 41.52, lon: 2.34 };
const end = { lat: 41.6, lon: 2.4 };

type Props = { position: { lat: number; lon: number } | null; tracking: boolean };

function setup({ position, tracking }: Props) {
  const setTrackingEnabled = vi.fn(() => true);
  const view = renderHook(
    (props: Props) =>
      useMapBearing({ position: props.position, tracking: props.tracking, setTrackingEnabled }),
    { initialProps: { position, tracking } },
  );
  return { ...view, setTrackingEnabled };
}

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.clearAllMocks();
});

describe("useMapBearing", () => {
  it("el primer clic marca l'inici i el segon el final", () => {
    const { result } = setup({ position: null, tracking: false });

    act(() => result.current.toggle());
    expect(result.current.active).toBe(true);
    // Obrir el panell no fa cap avís: l'estat es llegeix al mateix panell.
    expect(toastMock.info).not.toHaveBeenCalled();

    act(() => result.current.mark(start));
    expect(result.current.start).toEqual(start);
    expect(result.current.end).toBeNull();
    expect(result.current.from).toEqual(start);

    act(() => result.current.mark(end));
    expect(result.current.end).toEqual(end);
    expect(result.current.to).toEqual(end);
    expect(result.current.from).toEqual(start);

    // Un tercer clic mou el final, no torna a començar.
    act(() => result.current.mark({ lat: 41.7, lon: 2.5 }));
    expect(result.current.start).toEqual(start);
    expect(result.current.end).toEqual({ lat: 41.7, lon: 2.5 });
  });

  it("en tancar l'eina esborra els dos punts i no toca el GPS", () => {
    const { result, setTrackingEnabled } = setup({ position: me, tracking: true });

    act(() => result.current.toggle());
    act(() => result.current.mark(start));
    act(() => result.current.mark(end));
    act(() => result.current.toggle());

    expect(result.current.active).toBe(false);
    expect(result.current.start).toBeNull();
    expect(result.current.end).toBeNull();
    expect(result.current.startMode).toBe("point");
    expect(result.current.endMode).toBe("point");
    expect(setTrackingEnabled).not.toHaveBeenCalled();
  });

  it("l'inici al GPS encén el seguiment, avisa i la línia segueix la posició", () => {
    const { result, rerender, setTrackingEnabled } = setup({ position: null, tracking: false });

    act(() => result.current.toggle());
    act(() => result.current.useOwnPosition("start"));

    expect(result.current.startMode).toBe("gps");
    expect(setTrackingEnabled).toHaveBeenCalledWith(true);
    expect(toastMock.success).toHaveBeenCalledWith("Seguiment de la posició activat");
    expect(result.current.from).toBeNull();

    rerender({ position: me, tracking: true });
    expect(result.current.from).toEqual(me);

    // Amb l'inici al GPS, el primer clic ja és el final.
    act(() => result.current.mark(end));
    expect(result.current.end).toEqual(end);
    expect(result.current.start).toBeNull();
  });

  it("si el GPS ja estava encès no torna a avisar", () => {
    const { result, setTrackingEnabled } = setup({ position: me, tracking: true });

    act(() => result.current.toggle());
    act(() => result.current.useOwnPosition("start"));

    expect(setTrackingEnabled).not.toHaveBeenCalled();
    expect(toastMock.success).not.toHaveBeenCalled();
  });

  it("el final al GPS encén el seguiment i el segueix", () => {
    const { result, rerender, setTrackingEnabled } = setup({ position: null, tracking: false });

    act(() => result.current.toggle());
    act(() => result.current.mark(start));
    act(() => result.current.useOwnPosition("end"));

    expect(result.current.endMode).toBe("gps");
    expect(setTrackingEnabled).toHaveBeenCalledWith(true);
    expect(result.current.end).toBeNull();

    rerender({ position: me, tracking: true });
    expect(result.current.to).toEqual(me);
    expect(result.current.from).toEqual(start);
  });

  it("netejar torna al primer pas sense tancar l'eina", () => {
    const { result } = setup({ position: null, tracking: false });

    act(() => result.current.toggle());
    act(() => result.current.mark(start));
    act(() => result.current.mark(end));
    act(() => result.current.clearPoints());

    expect(result.current.active).toBe(true);
    expect(result.current.start).toBeNull();
    expect(result.current.end).toBeNull();
    expect(result.current.startMode).toBe("point");
    expect(result.current.endMode).toBe("point");
  });

  it("netejar oblida el darrer clic", () => {
    const { result } = setup({ position: null, tracking: false });

    act(() => result.current.toggle());
    act(() => result.current.mark(start));
    act(() => result.current.clearPoints());

    // El mateix punt, tot seguit: no s'ha de confondre amb el gest del marcador.
    act(() => result.current.mark(start));
    expect(result.current.start).toEqual(start);
  });

  it("no compta dues vegades el mateix clic sobre un marcador", () => {
    const { result } = setup({ position: null, tracking: false });

    act(() => result.current.toggle());
    // El clic arriba del marcador i del mapa, amb dos píxels de diferència.
    act(() => result.current.mark(start));
    act(() => result.current.mark({ lat: 41.5201, lon: 2.3401 }));

    expect(result.current.start).toEqual(start);
    expect(result.current.end).toBeNull();
  });

  it("Escape tanca l'eina i Supr esborra els punts", () => {
    const { result } = setup({ position: null, tracking: false });

    act(() => result.current.toggle());
    act(() => result.current.mark(start));
    act(() => result.current.mark(end));

    act(() => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "Delete" }));
    });
    expect(result.current.active).toBe(true);
    expect(result.current.end).toBeNull();

    act(() => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    });
    expect(result.current.active).toBe(false);
    expect(result.current.start).toBeNull();
  });

  it("les tecles no actuen amb l'eina tancada ni des d'un camp d'escriptura", () => {
    const { result } = setup({ position: null, tracking: false });

    act(() => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    });
    expect(result.current.active).toBe(false);

    act(() => result.current.toggle());
    const input = document.createElement("input");
    document.body.appendChild(input);
    act(() => {
      input.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    });
    expect(result.current.active).toBe(true);
    input.remove();
  });

  it("accepta un segon clic al mateix lloc quan ja ha passat l'estona", () => {
    vi.useFakeTimers();
    const { result } = setup({ position: null, tracking: false });

    act(() => result.current.toggle());
    act(() => result.current.mark(start));
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    act(() => result.current.mark(start));

    // El final pot coincidir amb l'inici: no es descarta per horari.
    expect(result.current.end).toEqual(start);
  });
});
