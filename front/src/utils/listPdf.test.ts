// @vitest-environment node
//
// Els informes de llista: el PDF real es dobla (pdfExport) perquè el que es
// prova aquí és què s'hi envia —columnes, files, enllaços i nom del fitxer—
// abans que pdfExport el pinti.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Adf } from "@territoriadf/contracts/adfs";
import type { HidrantFeature } from "@territoriadf/contracts/hidrants";
import type { IncidenciaFeature } from "@territoriadf/contracts/incidencies";
import type { PuntInteresFeature } from "@territoriadf/contracts/puntsInteres";

import { exportTablesToPdf } from "./pdfExport";
import { exportHidrantListPdf, exportIncidenciaListPdf, exportPuntInteresListPdf } from "./listPdf";

vi.mock("./pdfExport", () => ({
  exportTablesToPdf: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("./urlParams", () => ({
  getNodeShareUrl: (id: string) => `https://example.test/?node=${id}`,
  getIncidenciaShareUrl: (id: string) => `https://example.test/?incidencia=${id}`,
  getPuntInteresShareUrl: (id: string) => `https://example.test/?punt=${id}`,
}));

const ADF: Adf = {
  id: 278,
  nom: "ADF Montseny",
  osm_relations: [],
  bbox: null,
  center: null,
  tracking_shared: null,
  federation_id: null,
  created_at: null,
};

function hidrant(
  id: string,
  ui: Partial<HidrantFeature["properties"]["ui_fields"]>,
): HidrantFeature {
  return {
    type: "Feature",
    id,
    geometry: { type: "Point", coordinates: [1.8, 42.1] },
    properties: {
      id,
      osm_id: null,
      osm_tags: {},
      ui_fields: {
        type: "",
        position: "",
        couplings: "",
        diameters: "",
        pressure: "",
        street: "",
        num: "",
        barri: "",
        estat: "",
        surveyDate: "",
        ...ui,
      },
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

const HIDRANT: HidrantFeature = hidrant("h1", {
  street: "Carrer Major",
  num: "3",
  barri: "Centre",
  estat: "Operatiu",
  surveyDate: "2026-01-01",
  diameters: "45;70",
});

const INCIDENCIA: IncidenciaFeature = {
  type: "Feature",
  id: "i1",
  geometry: { type: "Point", coordinates: [1.8, 42.1] },
  properties: {
    id: "i1",
    titol: "Foc al bosc",
    tipus: "FOC",
    estat: "EN_PROGRES",
    prioritat: "ALTA",
    adf_id: 278,
    lat: 42.1,
    lon: 1.8,
    precisio: "EXACTA",
    visibilitat: "ADF_PRIVADA",
    creat_at: "2026-12-20T09:00:00.000Z",
    actualitzat_at: "2026-12-20T09:30:00.000Z",
  },
};

const PUNT: PuntInteresFeature = {
  type: "Feature",
  id: "p1",
  geometry: { type: "Point", coordinates: [1.8, 42.1] },
  properties: {
    id: "p1",
    adf_id: 278,
    titol: "Punt d'aigua",
    descripcio: null,
    icona: "💧",
    lat: 42.1,
    lon: 1.8,
    visibilitat: "ADF_PRIVADA",
    creat_per: null,
    creat_at: "2026-12-20T09:00:00.000Z",
    actualitzat_at: "2026-12-20T09:30:00.000Z",
  },
};

function optionsOfLastCall() {
  const calls = vi.mocked(exportTablesToPdf).mock.calls;
  return calls.at(-1)![0];
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-26T10:00:00.000Z"));
  vi.mocked(exportTablesToPdf).mockClear();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("exportHidrantListPdf", () => {
  it("munta la taula d'hidrants amb els filtres, les files i l'enllaç al node", async () => {
    await exportHidrantListPdf({
      adf: ADF,
      hidrants: [HIDRANT, hidrant("h2", {})],
      total: 5,
      filterDescription: "Estat: Operatiu",
    });

    const options = optionsOfLastCall();
    expect(options.title).toBe("Hidrants");
    expect(options.fileName).toBe("hidrants-278-2026-12-26.pdf");
    expect(options.subtitle).toContain("ADF 278 Montseny");
    expect(options.subtitle).toContain("Filtres — Estat: Operatiu");
    expect(options.tables).toHaveLength(1);
    expect(options.tables[0]!.title).toBe("Hidrants (2 de 5)");
    expect(options.tables[0]!.columns.map((column) => column.header)).toEqual([
      "Adreça",
      "Barri",
      "Estat",
      "Revisió",
      "Diàmetres",
      "Enllaç",
    ]);
    expect(options.tables[0]!.rows).toEqual([
      [
        "Carrer Major 3",
        "Centre",
        "Operatiu",
        "2026-01-01",
        "45, 70 mm",
        { kind: "link", url: "https://example.test/?node=h1" },
      ],
      [
        "Sense adreça",
        "",
        "Desconegut",
        "No revisat",
        "",
        { kind: "link", url: "https://example.test/?node=h2" },
      ],
    ]);
  });

  it("sense ADF ni filtres fa servir l'informe general", async () => {
    await exportHidrantListPdf({
      adf: null,
      hidrants: [],
      total: 0,
      filterDescription: "",
    });

    const options = optionsOfLastCall();
    expect(options.fileName).toBe("hidrants-general-2026-12-26.pdf");
    expect(options.subtitle).toContain("Totes les ADFs");
    expect(options.subtitle).toContain("Sense filtres");
    expect(options.tables[0]!.rows).toEqual([]);
  });
});

describe("exportPuntInteresListPdf", () => {
  it("munta la taula de punts d'interès amb visibilitat i enllaç al punt", async () => {
    await exportPuntInteresListPdf({
      adf: ADF,
      punts: [PUNT],
      total: 2,
      filterDescription: "Títol: aigua",
    });

    const options = optionsOfLastCall();
    expect(options.title).toBe("Punts d'interès");
    expect(options.fileName).toBe("punts-interes-278-2026-12-26.pdf");
    expect(options.subtitle).toContain("ADF 278 Montseny");
    expect(options.subtitle).toContain("Filtres — Títol: aigua");
    expect(options.tables).toHaveLength(1);
    expect(options.tables[0]!.title).toBe("Punts d'interès (1 de 2)");
    expect(options.tables[0]!.columns.map((column) => column.header)).toEqual([
      "Títol",
      "Visibilitat",
      "Actualitzat",
      "Enllaç",
    ]);
    expect(options.tables[0]!.rows).toEqual([
      [
        "Punt d'aigua",
        "🔒 Només la pròpia ADF",
        new Date("2026-12-20T09:30:00.000Z").toLocaleString("ca-ES"),
        { kind: "link", url: "https://example.test/?punt=p1" },
      ],
    ]);
  });
});

describe("exportIncidenciaListPdf", () => {
  it("munta la taula d'incidències amb les etiquetes i l'enllaç a la incidència", async () => {
    await exportIncidenciaListPdf({
      adf: ADF,
      incidencies: [INCIDENCIA],
      total: 3,
      filterDescription: "",
    });

    const options = optionsOfLastCall();
    expect(options.title).toBe("Incidències");
    expect(options.fileName).toBe("incidencies-278-2026-12-26.pdf");
    expect(options.subtitle).toContain("ADF 278 Montseny");
    expect(options.subtitle).toContain("Sense filtres");
    expect(options.tables).toHaveLength(1);
    expect(options.tables[0]!.title).toBe("Incidències (1 de 3)");
    expect(options.tables[0]!.columns.map((column) => column.header)).toEqual([
      "Títol",
      "Estat",
      "Prioritat",
      "Actualitzada",
      "Enllaç",
    ]);
    const row = options.tables[0]!.rows[0]!;
    expect(row[0]).toBe("Foc al bosc");
    expect(row[1]).toBe("EN PROGRÉS");
    expect(row[2]).toBe("Alta (Urgent! Perillós)");
    expect(row[3]).toBe(new Date("2026-12-20T09:30:00.000Z").toLocaleString("ca-ES"));
    expect(row[4]).toEqual({
      kind: "link",
      url: "https://example.test/?incidencia=i1",
    });
  });

  it("sense ADF ni filtres fa servir l'informe general", async () => {
    await exportIncidenciaListPdf({
      adf: null,
      incidencies: [],
      total: 0,
      filterDescription: "Prioritat: Alta",
    });

    const options = optionsOfLastCall();
    expect(options.fileName).toBe("incidencies-general-2026-12-26.pdf");
    expect(options.subtitle).toContain("Totes les ADFs");
    expect(options.subtitle).toContain("Filtres — Prioritat: Alta");
  });
});
