import { describe, expect, it } from "vitest";

import { TITOL_ZOOM_THRESHOLD, titolMode } from "./titolMode";

describe("titolMode", () => {
  it("amb la casella apagada no pinta cap títol, sigui quin sigui el zoom", () => {
    expect(titolMode(false, 10)).toBe("none");
    expect(titolMode(false, TITOL_ZOOM_THRESHOLD)).toBe("none");
    expect(titolMode(false, 20)).toBe("none");
  });

  it("fins a zoom 13 només surt en passar el ratolí", () => {
    expect(TITOL_ZOOM_THRESHOLD).toBe(14);
    expect(titolMode(true, 13.9)).toBe("hover");
  });

  it("a partir de zoom 14 surten tots alhora", () => {
    expect(titolMode(true, 14)).toBe("always");
    expect(titolMode(true, 17)).toBe("always");
  });
});
