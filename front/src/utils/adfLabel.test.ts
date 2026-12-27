// @vitest-environment node
//
// Etiqueta d'ADF: el número sempre hi és i el nom no ha de repetir el prefix.
import { describe, expect, it } from "vitest";

import { adfLabel } from "./adfLabel";

describe("adfLabel", () => {
  it("posa el número davant del nom i no repeteix el prefix ADF", () => {
    expect(adfLabel(278, "ADF Bombers")).toBe("ADF 278 Bombers");
    expect(adfLabel(278, "adf bombers")).toBe("ADF 278 bombers");
    expect(adfLabel(278, "Bombers")).toBe("ADF 278 Bombers");
  });

  it("si el nom falta deixa només el número", () => {
    expect(adfLabel(278, null)).toBe("ADF 278 ");
    expect(adfLabel(278, undefined)).toBe("ADF 278 ");
  });
});
