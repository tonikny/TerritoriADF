// @vitest-environment node
//
// Estat i icona dels hidrants: la revisió d'enguany i l'operativitat trien la
// icona del llistat i del mapa.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { getHidrantIconUrl, getHidrantStatus } from "./hidrantIcons";

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-06-15T12:00:00Z"));
});

afterEach(() => {
  vi.useRealTimers();
});

describe("getHidrantStatus", () => {
  it("sense data de revisió no té informació", () => {
    expect(getHidrantStatus({ surveyDate: "", estat: "Operatiu" })).toBe("no_info");
  });

  it("operatiu revisat aquest any és op_rev; si la revisió és d'un altre any, op_nrev", () => {
    expect(getHidrantStatus({ surveyDate: "2026-03-10", estat: "Operatiu" })).toBe("op_rev");
    expect(getHidrantStatus({ surveyDate: "2025-03-10", estat: "Operatiu" })).toBe("op_nrev");
  });

  it("fora de servei distingeix la revisió de l'any actual", () => {
    expect(getHidrantStatus({ surveyDate: "2026-01-01", estat: "Fora de servei" })).toBe("nop_rev");
    expect(getHidrantStatus({ surveyDate: "2024-01-01", estat: "Fora de servei" })).toBe(
      "nop_nrev",
    );
  });

  it("un estat desconegut no té informació", () => {
    expect(getHidrantStatus({ surveyDate: "2026-01-01", estat: "Desconegut" })).toBe("no_info");
  });
});

describe("getHidrantIconUrl", () => {
  it("retorna la imatge de cada estat", () => {
    expect(getHidrantIconUrl("op_rev")).toBe("/images/icons/hidrant_op_rev.png");
    expect(getHidrantIconUrl("op_nrev")).toBe("/images/icons/hidrant_op_nrev.png");
    expect(getHidrantIconUrl("nop_rev")).toBe("/images/icons/hidrant_nop_rev.png");
    expect(getHidrantIconUrl("nop_nrev")).toBe("/images/icons/hidrant_nop_nrev.png");
  });

  it("un estat sense informació o desconegut fa servir la imatge genèrica", () => {
    expect(getHidrantIconUrl("no_info")).toBe("/images/icons/hidrant_no_info.png");
    expect(getHidrantIconUrl("altres")).toBe("/images/icons/hidrant_no_info.png");
  });
});
