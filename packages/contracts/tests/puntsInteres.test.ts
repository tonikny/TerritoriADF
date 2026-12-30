import { describe, expect, it } from "vitest";

import {
  PUNT_INTERES_TIPUS,
  PUNT_INTERES_VISIBILITATS,
  puntInteresCreateSchema,
  puntInteresUpdateSchema,
  puntsInteresQuerySchema,
  type PuntInteresFeature,
} from "../src/puntsInteres.js";

const valid = {
  titol: "Presa d'aigua",
  tipus: "aigua",
  lat: 41.9,
  lon: 1.5,
};

describe("contracte de punts d'interès", () => {
  it("accepta un punt vàlid i posa els valors per defecte del servidor", () => {
    const parsed = puntInteresCreateSchema.parse(valid);
    expect(parsed).toEqual(valid);
    expect(PUNT_INTERES_TIPUS).toContain("aigua");
    expect(PUNT_INTERES_VISIBILITATS).toEqual(["ADF_PRIVADA", "TOTES_ADFS"]);
  });

  it("retalla el títol i rebutja un títol buit", () => {
    expect(puntInteresCreateSchema.parse({ ...valid, titol: "  Trobada  " }).titol).toBe("Trobada");
    expect(() => puntInteresCreateSchema.parse({ ...valid, titol: "   " })).toThrow();
  });

  it("rebutja tipus i visibilitats fora de la llista", () => {
    expect(() => puntInteresCreateSchema.parse({ ...valid, tipus: "inventat" })).toThrow();
    expect(() => puntInteresCreateSchema.parse({ ...valid, visibilitat: "PUBLICA" })).toThrow();
    expect(() => puntInteresCreateSchema.parse({ ...valid, visibilitat: "FEDERACIO" })).toThrow();
  });

  it("rebutja coordenades fora de rang i no finites", () => {
    expect(() => puntInteresCreateSchema.parse({ ...valid, lat: 91 })).toThrow();
    expect(() => puntInteresCreateSchema.parse({ ...valid, lon: -181 })).toThrow();
    expect(() => puntInteresCreateSchema.parse({ ...valid, lat: Number.NaN })).toThrow();
  });

  it("l'edició és parcial i accepta descripció nul·la", () => {
    const parsed = puntInteresUpdateSchema.parse({ titol: "Nou", descripcio: null });
    expect(parsed).toEqual({ titol: "Nou", descripcio: null });
    expect(puntInteresUpdateSchema.parse({}).titol).toBeUndefined();
  });

  it("la consulta filtra per ADF i tipus", () => {
    expect(puntsInteresQuerySchema.parse({ adf: "278", tipus: "risc" })).toEqual({
      adf: 278,
      tipus: "risc",
    });
    expect(() => puntsInteresQuerySchema.parse({ tipus: "inventat" })).toThrow();
  });

  it("el tipus Feature és GeoJSON Point amb les mateixes propietats", () => {
    const feature: PuntInteresFeature = {
      type: "Feature",
      id: "p1",
      geometry: { type: "Point", coordinates: [1.5, 41.9] },
      properties: {
        id: "p1",
        adf_id: 278,
        titol: "Presa",
        descripcio: null,
        tipus: "aigua",
        lat: 41.9,
        lon: 1.5,
        visibilitat: "ADF_PRIVADA",
        creat_per: null,
        creat_at: "2026-12-18T00:00:00.000Z",
        actualitzat_at: "2026-12-18T00:00:00.000Z",
      },
    };
    expect(feature.geometry.coordinates).toEqual([1.5, 41.9]);
  });
});
