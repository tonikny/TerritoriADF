import { describe, expect, it } from "vitest";

import {
  agoText,
  barWidth,
  bytesText,
  clockText,
  msText,
  perHundredText,
  rateText,
} from "./format";

describe("formats del monitoratge", () => {
  it("deixa un guió quan no hi ha hora", () => {
    expect(agoText(null)).toBe("—");
    expect(agoText(undefined)).toBe("—");
  });

  it("escriu el temps relatiu", () => {
    const twoMinutesAgo = new Date(Date.now() - 2 * 60_000 - 5_000).toISOString();
    const threeHoursAgo = new Date(Date.now() - 3 * 3_600_000).toISOString();

    expect(agoText(twoMinutesAgo)).toBe("fa 2 min");
    expect(agoText(threeHoursAgo)).toBe("fa 3 h");
  });

  it("passa un ISO a l'hora local i no a la UTC", () => {
    // 18:42 UTC del desembre és 19:42 a Madrid.
    expect(clockText("2026-12-04T18:42:00.000Z")).toBe("19:42");
    expect(clockText(null)).toBe("—");
    expect(clockText("no-és-una-data")).toBe("—");
  });

  it("formata mil·lisegons i taxes amb coma decimal", () => {
    expect(msText(12.4)).toBe("12 ms");
    expect(rateText(1.28)).toBe("1,3 ‰");
    expect(rateText(0)).toBe("0,0 ‰");
  });

  it("formata bytes en MB amb coma decimal", () => {
    expect(bytesText(0)).toBe("0,0 MB");
    expect(bytesText(1_572_864)).toBe("1,5 MB");
  });

  it("passa els casos de Leaflet a una ràtio per cada 100 usuaris", () => {
    expect(perHundredText(5, 200)).toBe("2,5 per cada 100 usuaris");
    expect(perHundredText(1, 3)).toBe("33,3 per cada 100 usuaris");
    expect(perHundredText(0, 10)).toBe("0,0 per cada 100 usuaris");
    // Sense usuaris actius no hi ha denominador.
    expect(perHundredText(3, 0)).toBe("—");
  });

  it("dona una amplada proporcional amb un mínim visible", () => {
    expect(barWidth(10, 40)).toBe("25%");
    expect(barWidth(1, 1_000)).toBe("2%");
    expect(barWidth(0, 40)).toBe("0%");
    expect(barWidth(5, 0)).toBe("0%");
  });
});
