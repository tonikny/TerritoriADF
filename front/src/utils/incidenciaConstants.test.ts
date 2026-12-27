// @vitest-environment node
//
// Constants i etiquetes de les incidències: les opcions dels formularis i dels
// filtres, i les funcions que en treuen la icona o l'etiqueta.
import { describe, expect, it } from "vitest";

import {
  ESTATS_INCIDENCIA,
  FILTRE_ESTATS_INCIDENCIA,
  PRIORITATS_INCIDENCIA,
  TIPUS_INCIDENCIA,
  VISIBILITATS_INCIDENCIA,
  displayCategoria,
  emojiPrioritatIncidencia,
  emojiTipusIncidencia,
  labelDeCategoria,
} from "./incidenciaConstants";

describe("emojiTipusIncidencia", () => {
  it("retorna la icona del tipus sense distingir majúscules", () => {
    expect(emojiTipusIncidencia("foc")).toBe("🔥");
    expect(emojiTipusIncidencia("ACCIDENT")).toBe("🚗");
  });

  it("retorna la icona genèrica si el tipus falta o no es coneix", () => {
    expect(emojiTipusIncidencia()).toBe("⚠️");
    expect(emojiTipusIncidencia("INVENTAT")).toBe("⚠️");
  });
});

describe("emojiPrioritatIncidencia", () => {
  it("retorna la icona de la prioritat sense distingir majúscules", () => {
    expect(emojiPrioritatIncidencia("baixa")).toBe("🟢");
    expect(emojiPrioritatIncidencia("ALTA")).toBe("🔴");
  });

  it("retorna la icona per defecte si falta o no es coneix", () => {
    expect(emojiPrioritatIncidencia()).toBe("🟡");
    expect(emojiPrioritatIncidencia(null)).toBe("🟡");
    expect(emojiPrioritatIncidencia("URGENT")).toBe("🟡");
  });
});

describe("labelDeCategoria", () => {
  it("troba l'etiqueta sense distingir majúscules", () => {
    expect(labelDeCategoria(ESTATS_INCIDENCIA, "en_progres")).toBe("EN PROGRÉS");
    expect(labelDeCategoria(PRIORITATS_INCIDENCIA, "mitjana")).toBe("Mitjana (Cal atenció)");
  });

  it("retorna el valor original si no és a la llista, o buit si falta", () => {
    expect(labelDeCategoria(ESTATS_INCIDENCIA, "Nou")).toBe("Nou");
    expect(labelDeCategoria(ESTATS_INCIDENCIA, null)).toBe("");
    expect(labelDeCategoria(ESTATS_INCIDENCIA)).toBe("");
  });
});

describe("displayCategoria", () => {
  it("posa la icona davant de l'etiqueta si en té", () => {
    expect(displayCategoria(TIPUS_INCIDENCIA, "fum")).toBe("💨 Columna de fum");
  });

  it("si no té icona mostra només l'etiqueta", () => {
    expect(displayCategoria(ESTATS_INCIDENCIA, "resolt")).toBe("RESOLT");
  });

  it("retorna el valor original si no és a la llista, o buit si falta", () => {
    expect(displayCategoria(VISIBILITATS_INCIDENCIA, "ALTRA")).toBe("ALTRA");
    expect(displayCategoria(VISIBILITATS_INCIDENCIA, null)).toBe("");
    expect(displayCategoria(VISIBILITATS_INCIDENCIA)).toBe("");
  });
});

describe("FILTRE_ESTATS_INCIDENCIA", () => {
  it("agrupa les opcions obertes sota OBERT i deixa TANCAT a part", () => {
    expect(FILTRE_ESTATS_INCIDENCIA).toEqual([
      { value: "OBERT_TOTES", label: "OBERT" },
      { value: "CREAT", label: "\u00a0\u00a0\u00a0CREAT" },
      { value: "EN_PROGRES", label: "\u00a0\u00a0\u00a0EN PROGRÉS" },
      { value: "RESOLT", label: "\u00a0\u00a0\u00a0RESOLT" },
      { value: "TANCAT", label: "TANCAT" },
    ]);
  });
});
