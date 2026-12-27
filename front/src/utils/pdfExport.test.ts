// @vitest-environment node
//
// Generació del PDF de taules. jsPDF es dobla amb un document fals que apunta
// les crides: així es prova la paginació, les columnes, les files buides, les
// cel·les d'enllaç i el guardat sense dependre del pintat real del PDF.
import { beforeEach, describe, expect, it, vi } from "vitest";

import { exportTablesToPdf } from "./pdfExport";

const state = vi.hoisted(() => ({ docs: [] as FakeJsPDF[] }));

type TextArgs = [text: string | string[], x: number, y: number, options?: unknown];

class FakeJsPDF {
  options: unknown;
  properties: unknown;
  internal = {
    pageSize: {
      getWidth: () => 210,
      getHeight: () => 297,
    },
  };
  texts: TextArgs[] = [];
  fillColors: number[][] = [];
  links: string[] = [];
  saved: string[] = [];
  pages = 1;

  constructor(options: unknown) {
    this.options = options;
    state.docs.push(this);
  }

  setProperties(properties: unknown) {
    this.properties = properties;
  }

  // Setters i dibuix que pdfExport crida però que aquest test no comprova.
  setFont() {}
  setFontSize() {}
  setTextColor() {}
  setDrawColor() {}
  setLineWidth() {}
  rect() {}
  line() {}

  setFillColor(...args: number[]) {
    this.fillColors.push(args);
  }

  text(...args: TextArgs) {
    this.texts.push(args);
  }

  splitTextToSize(text: string): string[] {
    return text.split("\n");
  }

  addPage() {
    this.pages += 1;
  }

  link(...args: unknown[]) {
    this.links.push((args[4] as { url: string }).url);
  }

  save(fileName: string) {
    this.saved.push(fileName);
  }
}

vi.mock("jspdf", () => ({ jsPDF: FakeJsPDF }));

function lastDoc(): FakeJsPDF {
  return state.docs.at(-1)!;
}

function textsOf(doc: FakeJsPDF): string[] {
  return doc.texts.map(([text]) => (Array.isArray(text) ? text.join("\n") : text));
}

beforeEach(() => {
  state.docs.length = 0;
});

describe("exportTablesToPdf", () => {
  it("pinta títol, subtítol, capçalera, files buides, enllaços i taula sense resultats", async () => {
    await exportTablesToPdf({
      title: "Llistat d'hidrants",
      subtitle: "ADF 278\nFiltres — Estat: Operatiu",
      fileName: "hidrants.pdf",
      tables: [
        {
          title: "Hidrants",
          columns: [
            { header: "Adreça", weight: 2 },
            { header: "Estat", weight: 1, align: "center" },
            { header: "Data", weight: 1, align: "right" },
            { header: "Enllaç", weight: 0.5, align: "center" },
          ],
          rows: [
            [
              "Carrer\nMajor",
              "Operatiu",
              "2026-01-01",
              { kind: "link", url: "https://example.test/?node=h1" },
            ],
            [
              "",
              "Fora de servei",
              "2026-01-02",
              { kind: "link", url: "https://example.test/?node=h2" },
            ],
            ["Només adreça", "Operatiu"],
          ],
        },
        {
          title: "Sense files",
          columns: [{ header: "Títol", weight: 1 }],
          rows: [],
        },
      ],
    });

    const doc = lastDoc();
    expect(doc.options).toEqual({ unit: "mm", format: "a4", orientation: "portrait" });
    expect(doc.properties).toEqual({ title: "Llistat d'hidrants" });
    expect(doc.saved).toEqual(["hidrants.pdf"]);
    expect(doc.pages).toBe(1);

    // El subtítol de dues línies es parteix i es pinta com una llista.
    expect(doc.texts).toContainEqual([["ADF 278", "Filtres — Estat: Operatiu"], 14, 28]);

    // Capçaleres: esquerra, centre i dreta.
    expect(doc.texts).toContainEqual(["Adreça", 16, 49.1, undefined]);
    expect(doc.texts).toContainEqual(["Estat", expect.any(Number), 49.1, { align: "center" }]);
    expect(doc.texts).toContainEqual(["Data", expect.any(Number), 49.1, { align: "right" }]);

    const texts = textsOf(doc);
    // Cel·la buida i les dues columnes que falten a l'última fila → guió.
    expect(texts.filter((text) => text === "—")).toHaveLength(3);
    expect(texts).toContain("Fora de servei");
    expect(texts).toContain("Sense resultats amb els filtres actuals.");

    // Dues cel·les d'enllaç → dues zones clicables amb la seva URL.
    expect(doc.links).toEqual(["https://example.test/?node=h1", "https://example.test/?node=h2"]);

    // Fila senar ombrejada i peu de pàgina.
    expect(doc.fillColors).toContainEqual([244, 246, 248]);
    expect(texts).toContain("Pàgina 1");
  });

  it("pagina les taules llargues i repeteix la capçalera a cada pàgina", async () => {
    // 35 files caben a la primera pàgina; 37 més omplen la segona i deixen la
    // segona taula sense lloc, que passa a la tercera.
    const rows = Array.from({ length: 72 }, (_, index) => [`Fila ${index + 1}`, `${index + 1}`]);
    await exportTablesToPdf({
      title: "Informe llarg",
      fileName: "llarg.pdf",
      tables: [
        {
          title: "Taula llarga",
          columns: [
            { header: "Nom", weight: 3 },
            { header: "Número", weight: 1, align: "right" },
          ],
          rows,
        },
        {
          title: "Taula curta",
          columns: [{ header: "Final", weight: 1 }],
          rows: [["Adeu"]],
        },
      ],
    });

    const doc = lastDoc();
    expect(doc.pages).toBe(3);
    expect(doc.saved).toEqual(["llarg.pdf"]);

    const texts = textsOf(doc);
    expect(texts.filter((text) => text === "Pàgina 1")).toHaveLength(1);
    expect(texts.filter((text) => text === "Pàgina 2")).toHaveLength(1);
    expect(texts.filter((text) => text === "Pàgina 3")).toHaveLength(1);
    // Capçalera de la taula llarga a cada pàgina on surt.
    expect(texts.filter((text) => text === "Nom").length).toBeGreaterThanOrEqual(2);
    expect(texts).toContain("Taula curta");
    expect(texts).toContain("Adeu");
  });

  it("accepta columnes amb pes zero sense dividir per zero", async () => {
    await exportTablesToPdf({
      title: "Pes zero",
      fileName: "zero.pdf",
      tables: [
        {
          title: "Taula",
          columns: [{ header: "Buit", weight: 0 }],
          rows: [["x"]],
        },
      ],
    });

    const doc = lastDoc();
    expect(doc.saved).toEqual(["zero.pdf"]);
    expect(textsOf(doc)).toContain("x");
  });

  it("sense subtítol no reserva espai per a ell", async () => {
    await exportTablesToPdf({
      title: "Només títol",
      fileName: "curt.pdf",
      tables: [
        {
          title: "Una fila",
          columns: [{ header: "H", weight: 1 }],
          rows: [["x"]],
        },
      ],
    });

    const doc = lastDoc();
    expect(doc.saved).toEqual(["curt.pdf"]);
    expect(doc.texts.some(([text]) => Array.isArray(text))).toBe(false);
    expect(textsOf(doc)).toContain("Només títol");
  });
});
