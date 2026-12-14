// @vitest-environment jsdom
//
// La càmera de la selecció: seleccionar un node ha d'enfocar a zoom 17 (la
// convenció neutral, com el seguiment) i deixar el punt per sobre del
// bottomsheet. `centerOn` espera 400 ms perquè el full ocupi la seva alçada.
import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { useMapFocus } from "./useMapFocus";

afterEach(() => {
  vi.useRealTimers();
});

describe("useMapFocus", () => {
  it("enfoca a zoom 17 en seleccionar un node", () => {
    vi.useFakeTimers();
    const { result } = renderHook(() => useMapFocus({ adf: null, hasDeepLink: true }));

    act(() => {
      result.current.centerOn({ lat: 41.9, lon: 2.1 });
      vi.advanceTimersByTime(400);
    });

    expect(result.current.focus).toMatchObject({
      kind: "point",
      position: { lat: 41.9, lon: 2.1 },
      zoom: 17,
      keepZoom: false,
    });
  });
});
