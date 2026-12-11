// @vitest-environment jsdom
//
// Costura d'esdeveniments del motor Leaflet: clic, menú contextual i pulsació
// llarga han d'arribar a l'aplicació com a `LatLon`. És el mateix contracte que
// ha de complir l'adaptador de MapLibre; jsdom no pot pintar el mapa, però sí
// executar aquesta capa.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, renderHook } from "@testing-library/react";
import type { Map as LeafletMap } from "leaflet";

import { useLeafletEvents } from "./Events";

/** Mapa fals: només el que fa servir la costura. */
function makeMap() {
  const container = document.createElement("div");
  const listeners = new Map<string, (event: unknown) => void>();
  const map = {
    on: vi.fn((type: string, handler: (event: unknown) => void) => {
      listeners.set(type, handler);
    }),
    off: vi.fn((type: string) => {
      listeners.delete(type);
    }),
    getContainer: () => container,
    // 10 px = 1 grau: fa visible la conversió de píxels a coordenades.
    containerPointToLatLng: ([x, y]: [number, number]) => ({ lat: y / 10, lng: x / 10 }),
  };
  return { map: map as unknown as LeafletMap, container, listeners, raw: map };
}

function touch(type: string, points: { x: number; y: number }[]): Event {
  const event = new Event(type);
  Object.defineProperty(event, "touches", {
    value: points.map((p) => ({ clientX: p.x, clientY: p.y })),
  });
  return event;
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.clearAllMocks();
});

describe("useLeafletEvents", () => {
  it("un clic dona la posició en LatLon", () => {
    const { map, listeners } = makeMap();
    const onClick = vi.fn();
    renderHook(() => useLeafletEvents(map, { onClick }));

    listeners.get("click")?.({ latlng: { lat: 42.1, lng: 1.8 } });

    expect(onClick).toHaveBeenCalledWith({ lat: 42.1, lon: 1.8 });
  });

  it("el menú contextual atura el del navegador i dona la posició", () => {
    const { map, listeners } = makeMap();
    const onContextMenu = vi.fn();
    const preventDefault = vi.fn();
    renderHook(() => useLeafletEvents(map, { onContextMenu }));

    listeners.get("contextmenu")?.({
      latlng: { lat: 42.1, lng: 1.8 },
      originalEvent: { preventDefault },
    });

    expect(preventDefault).toHaveBeenCalled();
    expect(onContextMenu).toHaveBeenCalledWith({ lat: 42.1, lon: 1.8 });
  });

  it("la pulsació llarga dona la posició del dit", () => {
    const { map, container } = makeMap();
    const onLongPress = vi.fn();
    renderHook(() => useLeafletEvents(map, { onLongPress }));

    container.dispatchEvent(touch("touchstart", [{ x: 20, y: 30 }]));
    vi.advanceTimersByTime(800);

    expect(onLongPress).toHaveBeenCalledWith({ lat: 3, lon: 2 });
  });

  it("el contextmenu que arriba després d'una pulsació llarga s'ignora", () => {
    const { map, container, listeners } = makeMap();
    const onContextMenu = vi.fn();
    const preventDefault = vi.fn();
    renderHook(() => useLeafletEvents(map, { onContextMenu }));

    container.dispatchEvent(touch("touchstart", [{ x: 20, y: 30 }]));
    vi.advanceTimersByTime(800);
    listeners.get("contextmenu")?.({
      latlng: { lat: 1, lng: 1 },
      originalEvent: { preventDefault },
    });

    expect(onContextMenu).not.toHaveBeenCalled();
  });

  it("en desmuntar treu els escoltadors i cancel·la la pulsació", () => {
    const { map, container, raw } = makeMap();
    const onLongPress = vi.fn();
    const { unmount } = renderHook(() => useLeafletEvents(map, { onLongPress }));

    container.dispatchEvent(touch("touchstart", [{ x: 20, y: 30 }]));
    unmount();
    vi.advanceTimersByTime(800);

    expect(raw.off).toHaveBeenCalledWith("click", expect.any(Function));
    expect(raw.off).toHaveBeenCalledWith("contextmenu", expect.any(Function));
    expect(onLongPress).not.toHaveBeenCalled();
  });
});
