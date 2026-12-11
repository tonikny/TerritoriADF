// @vitest-environment jsdom
//
// Pulsació llarga sobre el mapa: dispara al cap de 800 ms, però només si el dit
// no es mou més de 10 px i no n'arriba un segon (pinch). Després, el
// `contextmenu` del navegador ha de quedar suprimit uns segons.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { attachLongPress, isRecentLongPress } from "./longPress";

/** jsdom no construeix `TouchEvent`: es crea un event i s'hi posa `touches`. */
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
  vi.useRealTimers();
});

describe("attachLongPress", () => {
  it("dispara al cap del retard amb la posició del dit", () => {
    const container = document.createElement("div");
    const onLongPress = vi.fn();
    attachLongPress(container, onLongPress);

    container.dispatchEvent(touch("touchstart", [{ x: 10, y: 20 }]));
    vi.advanceTimersByTime(799);
    expect(onLongPress).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1);
    expect(onLongPress).toHaveBeenCalledWith(10, 20);
  });

  it("un drag de més de 10 px el cancel·la", () => {
    const container = document.createElement("div");
    const onLongPress = vi.fn();
    attachLongPress(container, onLongPress);

    container.dispatchEvent(touch("touchstart", [{ x: 10, y: 10 }]));
    container.dispatchEvent(touch("touchmove", [{ x: 40, y: 10 }]));
    vi.advanceTimersByTime(1000);

    expect(onLongPress).not.toHaveBeenCalled();
  });

  it("un moviment petit no el cancel·la", () => {
    const container = document.createElement("div");
    const onLongPress = vi.fn();
    attachLongPress(container, onLongPress);

    container.dispatchEvent(touch("touchstart", [{ x: 10, y: 10 }]));
    container.dispatchEvent(touch("touchmove", [{ x: 14, y: 13 }]));
    vi.advanceTimersByTime(800);

    expect(onLongPress).toHaveBeenCalledWith(10, 10);
  });

  it("dos dits (pinch) el cancel·len", () => {
    const container = document.createElement("div");
    const onLongPress = vi.fn();
    attachLongPress(container, onLongPress);

    container.dispatchEvent(touch("touchstart", [{ x: 10, y: 10 }]));
    container.dispatchEvent(
      touch("touchstart", [
        { x: 10, y: 10 },
        { x: 40, y: 40 },
      ]),
    );
    vi.advanceTimersByTime(1000);

    expect(onLongPress).not.toHaveBeenCalled();
  });

  it("aixecar el dit abans del retard no dispara res", () => {
    const container = document.createElement("div");
    const onLongPress = vi.fn();
    attachLongPress(container, onLongPress);

    container.dispatchEvent(touch("touchstart", [{ x: 10, y: 10 }]));
    container.dispatchEvent(touch("touchend", []));
    vi.advanceTimersByTime(1000);

    expect(onLongPress).not.toHaveBeenCalled();
  });

  it("en desmuntar no queda cap temporitzador", () => {
    const container = document.createElement("div");
    const onLongPress = vi.fn();
    const detach = attachLongPress(container, onLongPress);

    container.dispatchEvent(touch("touchstart", [{ x: 10, y: 10 }]));
    detach();
    vi.advanceTimersByTime(1000);

    expect(onLongPress).not.toHaveBeenCalled();
  });

  it("marca la pulsació recent perquè el contextmenu no surti", () => {
    const container = document.createElement("div");
    attachLongPress(container, () => undefined);

    container.dispatchEvent(touch("touchstart", [{ x: 1, y: 1 }]));
    vi.advanceTimersByTime(800);
    expect(isRecentLongPress()).toBe(true);

    // Passada la finestra de 1,2 s, el contextmenu torna a ser del navegador.
    vi.advanceTimersByTime(1_300);
    expect(isRecentLongPress()).toBe(false);
  });
});
