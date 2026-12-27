// Test de lògica pura: comprova si un hidrant cau dins dels límits de l'ADF.
import { describe, expect, it } from "vitest";

import { isPointInBoundary } from "./boundary";

/** Rectangle de lon 0..2 i lat 0..2, en format GeoJSON `[lon, lat]`. */
const SQUARE = JSON.stringify({
  geometry: {
    type: "Polygon",
    coordinates: [
      [
        [0, 0],
        [0, 2],
        [2, 2],
        [2, 0],
        [0, 0],
      ],
    ],
  },
});

const MULTI = JSON.stringify({
  geometry: {
    type: "MultiPolygon",
    coordinates: [
      [
        [
          [0, 0],
          [0, 1],
          [1, 1],
          [1, 0],
          [0, 0],
        ],
      ],
      [
        [
          [10, 10],
          [10, 11],
          [11, 11],
          [11, 10],
          [10, 10],
        ],
      ],
    ],
  },
});

describe("isPointInBoundary", () => {
  it("sense límits deixa passar tot el que arriba", () => {
    expect(isPointInBoundary(42.1, 1.8, null)).toBe(true);
  });

  it("un punt dins del polígon hi és i un de fora no", () => {
    expect(isPointInBoundary(1, 1, SQUARE)).toBe(true);
    expect(isPointInBoundary(5, 5, SQUARE)).toBe(false);
    // Fora del rectangle però dins de la seva alçada: el test de creuament no s'ha de confondre.
    expect(isPointInBoundary(1, 3, SQUARE)).toBe(false);
  });

  it("un MultiPolygon accepta qualsevol dels seus polígons", () => {
    expect(isPointInBoundary(0.5, 0.5, MULTI)).toBe(true);
    expect(isPointInBoundary(10.5, 10.5, MULTI)).toBe(true);
    expect(isPointInBoundary(5, 5, MULTI)).toBe(false);
  });

  it("una frontera trencada no bloqueja res", () => {
    expect(isPointInBoundary(1, 1, "{no és json")).toBe(true);
    expect(isPointInBoundary(1, 1, JSON.stringify({}))).toBe(true);
    expect(
      isPointInBoundary(1, 1, JSON.stringify({ geometry: { type: "Polygon", coordinates: [] } })),
    ).toBe(true);
    expect(
      isPointInBoundary(
        1,
        1,
        JSON.stringify({ geometry: { type: "Polygon", coordinates: [[null]] } }),
      ),
    ).toBe(false);
    expect(
      isPointInBoundary(1, 1, JSON.stringify({ geometry: { type: "Point", coordinates: [1, 1] } })),
    ).toBe(true);
    expect(
      isPointInBoundary(
        1,
        1,
        JSON.stringify({ geometry: { type: "MultiPolygon", coordinates: [[]] } }),
      ),
    ).toBe(false);
  });

  it("salta els vèrtexs incomplets d'un anell", () => {
    const ring = JSON.stringify({
      geometry: {
        type: "Polygon",
        coordinates: [[[], [0, 0], [0, 2], [2, 2], [2, 0], null]],
      },
    });

    expect(isPointInBoundary(1, 1, ring)).toBe(true);
    expect(isPointInBoundary(5, 5, ring)).toBe(false);
  });
});
