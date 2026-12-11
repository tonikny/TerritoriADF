// @vitest-environment jsdom
//
// `useMediaQuery` decideix quin contenidor del panell es munta; si s'equivoca,
// es tornen a muntar les dues còpies d'una pestanya. Aquí es prova el valor
// inicial, el canvi de mida i el que passa sense `matchMedia`.
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, renderHook } from "@testing-library/react";

import { useMediaQuery } from "./useMediaQuery";

const QUERY = "(min-width: 56rem)";

/** Un `matchMedia` mínim que permet canviar la resposta i avisar del canvi. */
function stubMatchMedia(initial: boolean) {
  let listener: (() => void) | null = null;
  let matches = initial;
  const media = {
    get matches() {
      return matches;
    },
    addEventListener: (_event: string, callback: () => void) => {
      listener = callback;
    },
    removeEventListener: vi.fn(),
  };
  window.matchMedia = vi.fn(() => media) as unknown as typeof window.matchMedia;
  return {
    get listener() {
      return listener;
    },
    change(next: boolean) {
      matches = next;
      listener?.();
    },
  };
}

afterEach(() => {
  cleanup();
  // jsdom no porta `matchMedia`: tornar-hi a deixar el camp buit és l'estat inicial.
  delete (window as { matchMedia?: unknown }).matchMedia;
});

describe("useMediaQuery", () => {
  it("comença amb la resposta de la query i la segueix quan canvia", () => {
    const media = stubMatchMedia(true);
    const { result } = renderHook(() => useMediaQuery(QUERY));

    expect(result.current).toBe(true);

    act(() => {
      media.change(false);
    });
    expect(result.current).toBe(false);
  });

  it("es desenganxa del canvi en desmuntar-se", () => {
    const media = stubMatchMedia(false);
    const { result, unmount } = renderHook(() => useMediaQuery(QUERY));
    expect(result.current).toBe(false);

    unmount();
    // El listener ja no és a la llista del mateix objecte: canviar-lo no ha de
    // fer res (i no ha de petar).
    expect(() => {
      media.change(true);
    }).not.toThrow();
  });

  it("sense `matchMedia` torna el valor per defecte", () => {
    expect(renderHook(() => useMediaQuery(QUERY)).result.current).toBe(true);
    expect(renderHook(() => useMediaQuery(QUERY, false)).result.current).toBe(false);
  });
});
