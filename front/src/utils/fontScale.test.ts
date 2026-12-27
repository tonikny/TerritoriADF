// @vitest-environment jsdom
//
// Escala de lletra: només s'accepten les quatre mides conegudes i el canvi
// s'aplica al document i queda desat.
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { FONT_SCALES, getFontScale, setFontScale } from "./fontScale";

const KEY = "territoriadf_font_scale";

beforeEach(() => {
  localStorage.clear();
  document.documentElement.style.fontSize = "";
});

afterEach(() => {
  localStorage.clear();
  document.documentElement.style.fontSize = "";
});

describe("getFontScale", () => {
  it("sense res desat o amb un valor desconegut torna Normal", () => {
    expect(getFontScale()).toBe(1);

    localStorage.setItem(KEY, "2");
    expect(getFontScale()).toBe(1);
  });

  it("llegeix qualsevol de les mides permeses", () => {
    for (const scale of FONT_SCALES) {
      localStorage.setItem(KEY, String(scale.value));
      expect(getFontScale()).toBe(scale.value);
    }
  });
});

describe("setFontScale", () => {
  it("desa la mida i l'aplica a l'arrel del document", () => {
    setFontScale(1.15);

    expect(localStorage.getItem(KEY)).toBe("1.15");
    expect(document.documentElement.style.fontSize).toBe("115%");
  });
});
