// @vitest-environment jsdom
//
// Regressió de l'enllaç `?punt=`: el detall s'ha d'obrir encara que la llista
// de punts canvie (carregue o arribe buida) abans que resolta la petició.
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { PuntInteresFeature } from "@territoriadf/contracts/puntsInteres";

import { useMapDeepLinks } from "./useMapDeepLinks";

type Props = Parameters<typeof useMapDeepLinks>[0];

function punt(id: string): PuntInteresFeature {
  return {
    type: "Feature",
    id,
    geometry: { type: "Point", coordinates: [1.6, 41.6] },
    properties: { id, titol: `Punt ${id}`, icona: "💧" },
  } as unknown as PuntInteresFeature;
}

function props(overrides: Partial<Props> = {}): Props {
  return {
    nodeId: null,
    incidenciaId: null,
    puntId: "p1",
    features: [],
    incidenciaFeatures: [],
    puntInteresFeatures: [],
    fetchPuntInteres: vi.fn(() => Promise.resolve(null)),
    selectNode: vi.fn(),
    selectIncidencia: vi.fn(),
    selectPuntInteres: vi.fn(),
    ...overrides,
  };
}

afterEach(cleanup);

describe("useMapDeepLinks amb ?punt=", () => {
  it("obre el punt pel deep link encara que la llista arribe abans que el detall", async () => {
    let resolveFetch!: (feature: PuntInteresFeature | null) => void;
    const fetchPuntInteres = vi.fn(
      () =>
        new Promise<PuntInteresFeature | null>((resolve) => {
          resolveFetch = resolve;
        }),
    );
    const selectPuntInteres = vi.fn();
    const initial = props({ fetchPuntInteres, selectPuntInteres });

    const { rerender } = renderHook((current: Props) => useMapDeepLinks(current), {
      initialProps: initial,
    });

    const feature = punt("p1");
    // La llista carrega mentre el detall encara no ha respost.
    rerender({ ...initial, puntInteresFeatures: [feature] });
    expect(selectPuntInteres).toHaveBeenCalledWith(feature);

    // El detall arriba després: no ha de obrir el punt una segona vegada.
    await act(async () => {
      resolveFetch(feature);
    });
    expect(selectPuntInteres).toHaveBeenCalledTimes(1);
  });

  it("obre el punt pel deep link si la llista arribe sense el punt i el detall després", async () => {
    let resolveFetch!: (feature: PuntInteresFeature | null) => void;
    const fetchPuntInteres = vi.fn(
      () =>
        new Promise<PuntInteresFeature | null>((resolve) => {
          resolveFetch = resolve;
        }),
    );
    const selectPuntInteres = vi.fn();
    const initial = props({ fetchPuntInteres, selectPuntInteres });

    const { rerender } = renderHook((current: Props) => useMapDeepLinks(current), {
      initialProps: initial,
    });

    rerender({ ...initial, puntInteresFeatures: [punt("altre")] });
    expect(selectPuntInteres).not.toHaveBeenCalled();
    expect(fetchPuntInteres).toHaveBeenCalledWith("p1");

    const feature = punt("p1");
    await act(async () => {
      resolveFetch(feature);
    });
    expect(selectPuntInteres).toHaveBeenCalledWith(feature);
    expect(selectPuntInteres).toHaveBeenCalledTimes(1);
  });
});
