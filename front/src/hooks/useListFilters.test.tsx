// @vitest-environment jsdom
//
// Filtres de les llistes de mapa: estat, text i el resum que surt als informes.
// Són lògica pura dins d'un hook i decideixen quins hidrants veu l'usuari.
import { describe, expect, it } from "vitest";
import { act, renderHook } from "@testing-library/react";
import type { HidrantFeature } from "@territoriadf/contracts/hidrants";
import type { IncidenciaFeature } from "@territoriadf/contracts/incidencies";

import { useHidrantFilters, useIncidenciaFilters } from "./useListFilters";

function hidrant(id: string, street: string, estat: string): HidrantFeature {
  return {
    type: "Feature",
    id,
    geometry: { type: "Point", coordinates: [1.8, 42.1] },
    properties: {
      id,
      osm_id: null,
      osm_tags: {},
      ui_fields: {
        type: "pillar",
        position: "lane",
        couplings: "2",
        diameters: "45",
        pressure: "5",
        street,
        num: "1",
        barri: "Centre",
        estat,
        surveyDate: "",
      },
      service_tags: {},
      sync_status: "SYNCED",
      sync_error: null,
      synced_at: null,
      remote_osm_tags: null,
      remote_lat: null,
      remote_lon: null,
      updated_at: null,
    },
  };
}

function incidencia(
  id: string,
  estat: IncidenciaFeature["properties"]["estat"],
  prioritat: "ALTA" | "BAIXA",
) {
  return {
    type: "Feature" as const,
    id,
    geometry: { type: "Point" as const, coordinates: [1.8, 42.1] as [number, number] },
    properties: {
      id,
      titol: id,
      tipus: "FUM",
      estat,
      prioritat,
      adf_id: 278,
      lat: 42.1,
      lon: 1.8,
      precisio: "EXACTA" as const,
      visibilitat: "ADF_PRIVADA" as const,
      creat_at: "2026-01-01T00:00:00.000Z",
      actualitzat_at: "2026-01-01T00:00:00.000Z",
    },
  } satisfies IncidenciaFeature;
}

const HIDRANTS = [
  hidrant("h1", "Carrer Major", "Operatiu"),
  hidrant("h2", "Plaça Nova", "Fora de servei"),
  hidrant("h3", "Camí Ral", ""),
];

describe("useHidrantFilters", () => {
  it("sense filtres mostra-ho tot i no es considera filtrat", () => {
    const { result } = renderHook(() => useHidrantFilters(HIDRANTS));

    expect(result.current.filtered).toHaveLength(3);
    expect(result.current.total).toBe(3);
    expect(result.current.isFiltered).toBe(false);
    expect(result.current.description).toBe("");
  });

  it("filtra per estat i per «sense dades»", () => {
    const { result } = renderHook(() => useHidrantFilters(HIDRANTS));

    act(() => result.current.setEstat("Operatiu"));
    expect(result.current.filtered.map((f) => f.id)).toEqual(["h1"]);

    act(() => result.current.setEstat("DESCONEGUT"));
    expect(result.current.filtered.map((f) => f.id)).toEqual(["h3"]);
    expect(result.current.description).toBe("estat «sense dades»");
  });

  it("cerca pels camps de carrer, número i barri sense mirar majúscules", () => {
    const { result } = renderHook(() => useHidrantFilters(HIDRANTS));

    act(() => result.current.setSearch("  PLAÇA  "));
    expect(result.current.filtered.map((f) => f.id)).toEqual(["h2"]);
    expect(result.current.description).toBe("cerca «PLAÇA»");

    act(() => result.current.setSearch("centre"));
    expect(result.current.filtered).toHaveLength(3);
  });

  it("barreja estat i cerca al resum", () => {
    const { result } = renderHook(() => useHidrantFilters(HIDRANTS));

    act(() => {
      result.current.setEstat("Fora de servei");
      result.current.setSearch("plaça");
    });

    expect(result.current.filtered.map((f) => f.id)).toEqual(["h2"]);
    expect(result.current.description).toBe("estat «Fora de servei» · cerca «plaça»");
    expect(result.current.isFiltered).toBe(true);
  });
});

describe("useIncidenciaFilters", () => {
  const INCIDENCIES = [
    incidencia("i1", "CREAT", "ALTA"),
    incidencia("i2", "RESOLT", "BAIXA"),
    incidencia("i3", "TANCAT", "ALTA"),
  ];

  it("per defecte és «Obert» i deixa fora les tancades", () => {
    const { result } = renderHook(() => useIncidenciaFilters(INCIDENCIES));

    expect(result.current.estat).toBe("OBERT_TOTES");
    expect(result.current.filtered.map((f) => f.id)).toEqual(["i1", "i2"]);
    expect(result.current.total).toBe(2);
    expect(result.current.isFiltered).toBe(false);
  });

  it("triar Tancat al desplegable és l'única manera de veure-les", () => {
    const { result } = renderHook(() => useIncidenciaFilters(INCIDENCIES));

    act(() => result.current.setEstat("TANCAT"));

    expect(result.current.filtered.map((f) => f.id)).toEqual(["i3"]);
    expect(result.current.total).toBe(1);
    expect(result.current.description).toBe("estat «TANCAT»");
  });

  it("filtra per estat i per prioritat a la vegada", () => {
    const { result } = renderHook(() => useIncidenciaFilters(INCIDENCIES));

    act(() => result.current.setEstat("CREAT"));
    expect(result.current.filtered.map((f) => f.id)).toEqual(["i1"]);

    act(() => result.current.setPrioritat("BAIXA"));
    expect(result.current.filtered).toHaveLength(0);
  });

  it("el resum fa servir l'etiqueta curta de cada opció", () => {
    const { result } = renderHook(() => useIncidenciaFilters(INCIDENCIES));

    act(() => {
      result.current.setEstat("EN_PROGRES");
      result.current.setPrioritat("ALTA");
    });

    expect(result.current.description).toBe("estat «EN PROGRÉS» · prioritat «Alta»");
  });
});
