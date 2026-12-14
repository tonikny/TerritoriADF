import { describe, expect, it } from "vitest";

import { bearingDegrees, bearingLabel, formatDistance } from "./bearing";

const origin = { lat: 41.5, lon: 2.3 };

describe("bearingDegrees", () => {
  it("dona 0 al nord, 90 a l'est, 180 al sud i 270 a l'oest", () => {
    expect(bearingDegrees(origin, { lat: 41.6, lon: 2.3 })).toBeCloseTo(0, 5);
    expect(bearingDegrees(origin, { lat: 41.5, lon: 2.4 })).toBeCloseTo(90, 0);
    expect(bearingDegrees(origin, { lat: 41.4, lon: 2.3 })).toBeCloseTo(180, 5);
    expect(bearingDegrees(origin, { lat: 41.5, lon: 2.2 })).toBeCloseTo(270, 0);
  });

  it("sempre queda dins de 0–360, també passant pel nord per l'oest", () => {
    const degrees = bearingDegrees(origin, { lat: 41.6, lon: 2.2 });
    expect(degrees).toBeGreaterThan(0);
    expect(degrees).toBeLessThan(360);
  });
});

describe("formatDistance", () => {
  it("fa servir metres fins a 1 km i quilòmetres amb coma a partir d'aquí", () => {
    expect(formatDistance(0)).toBe("0 m");
    expect(formatDistance(812.4)).toBe("812 m");
    expect(formatDistance(1000)).toBe("1,0 km");
    expect(formatDistance(1234)).toBe("1,2 km");
  });
});

describe("bearingLabel", () => {
  it("ajunta la distància i els graus, amb 360 com a 0", () => {
    expect(bearingLabel(origin, { lat: 41.5, lon: 2.4 })).toMatch(/^[\d,]+ (m|km) · 90°$/);
    // Un punt gairebé al nord: 359,9° s'arrodoneix a 360 i s'ha de veure com a 0°.
    expect(bearingLabel({ lat: 0, lon: 0 }, { lat: 1, lon: -0.001 })).toMatch(/· 0°$/);
  });
});
