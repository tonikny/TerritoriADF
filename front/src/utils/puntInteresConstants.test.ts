// @vitest-environment node
//
// Constants i etiquetes dels punts d'interès: les opcions dels formularis,
// els filtres i els informes fan servir la mateixa llista.
import { describe, expect, it } from "vitest";
import {
  PUNT_INTERES_ICONES,
  PUNT_INTERES_VISIBILITATS,
} from "@territoriadf/contracts/puntsInteres";

import {
  ICONES_PUNT_INTERES,
  VISIBILITATS_PUNT_INTERES,
  formatVisibilitatPuntInteres,
} from "./puntInteresConstants";

describe("ICONES_PUNT_INTERES", () => {
  it("inclou totes les icones del contracte amb una etiqueta", () => {
    expect(ICONES_PUNT_INTERES.map((icona) => icona.value)).toEqual([...PUNT_INTERES_ICONES]);
    expect(ICONES_PUNT_INTERES.every((icona) => icona.label.length > 0)).toBe(true);
  });
});

describe("formatVisibilitatPuntInteres", () => {
  it("mostra icona i etiqueta per a les visibilitats conegudes", () => {
    expect(VISIBILITATS_PUNT_INTERES.map((v) => v.value)).toEqual([...PUNT_INTERES_VISIBILITATS]);
    expect(formatVisibilitatPuntInteres("ADF_PRIVADA")).toBe("🔒 Només la pròpia ADF");
    expect(formatVisibilitatPuntInteres("TOTES_ADFS")).toBe("👥 Totes les ADFs");
  });

  it("retorna el valor original si no es coneix, o buit si falta", () => {
    expect(formatVisibilitatPuntInteres("ALTRA")).toBe("ALTRA");
    expect(formatVisibilitatPuntInteres(null)).toBe("");
    expect(formatVisibilitatPuntInteres()).toBe("");
  });
});
