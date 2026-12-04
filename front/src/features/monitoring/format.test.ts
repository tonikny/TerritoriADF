import { describe, expect, it } from "vitest";

import { agoText, barWidth, msText, rateText } from "./format";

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

  it("formata mil·lisegons i taxes amb coma decimal", () => {
    expect(msText(12.4)).toBe("12 ms");
    expect(rateText(1.28)).toBe("1,3 ‰");
    expect(rateText(0)).toBe("0,0 ‰");
  });

  it("dona una amplada proporcional amb un mínim visible", () => {
    expect(barWidth(10, 40)).toBe("25%");
    expect(barWidth(1, 1_000)).toBe("2%");
    expect(barWidth(0, 40)).toBe("0%");
    expect(barWidth(5, 0)).toBe("0%");
  });
});
