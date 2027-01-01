import { describe, expect, it } from "vitest";

import { ZOOM_THRESHOLDS, titolMode } from "./zoomThresholds";

describe("ZOOM_THRESHOLDS", () => {
  it("centralitza els llindars del mapa en un sol lloc", () => {
    expect(ZOOM_THRESHOLDS).toEqual({
      adfCenter: 14,
      titols: 14,
      focus: 15,
      node: 17,
    });
  });
});

describe("titolMode", () => {
  it("amb la casella apagada no pinta cap títol, sigui quin sigui el zoom", () => {
    expect(titolMode(false, 10)).toBe("none");
    expect(titolMode(false, ZOOM_THRESHOLDS.titols)).toBe("none");
    expect(titolMode(false, 20)).toBe("none");
  });

  it("fins a zoom 13 només surt en passar el ratolí", () => {
    expect(titolMode(true, 13.9)).toBe("hover");
  });

  it("a partir de zoom 14 surten tots alhora", () => {
    expect(titolMode(true, 14)).toBe("always");
    expect(titolMode(true, 17)).toBe("always");
  });
});
