/**
 * Piles del navegador: el que es pot demanar i com es tradueix.
 *
 * `error.stack` sempre porta posicions del bundle, perquè els source maps només
 * serveixen per pintar la consola. Aquests tests fixen les dues coses que
 * importen: que només es demanin mapes del nostre host i sota `/assets/`, i que
 * el que no es pot resoldre quedi intacte.
 */
import { describe, expect, it } from "vitest";

import {
  allowedHosts,
  mapUrlFor,
  parseFrame,
  resetSourceMapCache,
  symbolicateStack,
} from "../src/services/sourceMaps.js";

/** Mapa mínim vàlid: qualsevol posició de la línia 1 va al fitxer font. */
const MAP = JSON.stringify({
  version: 3,
  sources: ["src/features/map/MapView.tsx"],
  names: [],
  mappings: "AAAA",
  sourcesContent: ["export function Mapa() {}"],
});

const HOSTS = ["territori.example"];

describe("URLs acceptades", () => {
  it("treu el host de BASE_DOMAIN_URL amb o sense esquema i camí", () => {
    expect(allowedHosts("territori.example")).toEqual(["territori.example"]);
    expect(allowedHosts("https://territori.example/")).toEqual(["territori.example"]);
    expect(allowedHosts("")).toEqual([]);
  });

  it("només demana mapes del nostre host i sota /assets/", () => {
    expect(mapUrlFor("https://territori.example/assets/index-abc.js", HOSTS)).toBe(
      "https://territori.example/assets/index-abc.js.map",
    );
    // Un altre host és el que impediria que el client fes demanar URL arbitràries.
    expect(mapUrlFor("https://altre.example/assets/index-abc.js", HOSTS)).toBeNull();
    expect(mapUrlFor("https://territori.example/src/main.tsx", HOSTS)).toBeNull();
    expect(mapUrlFor("https://territori.example/assets/styles.css", HOSTS)).toBeNull();
    expect(mapUrlFor("no és una URL", HOSTS)).toBeNull();
  });

  it("reconeix els marcs amb i sense nom de funció", () => {
    expect(
      parseFrame("    at Mapa (https://territori.example/assets/index-abc.js:1:87344)"),
    ).toEqual({
      fn: "Mapa",
      url: "https://territori.example/assets/index-abc.js",
      line: 1,
      column: 87344,
    });
    expect(parseFrame("    at https://territori.example/assets/index-abc.js:3:12")).toMatchObject({
      fn: null,
      line: 3,
      column: 12,
    });
    expect(parseFrame("TypeError: boom")).toBeNull();
  });
});

describe("traducció de la pila", () => {
  it("canvia els marcs del bundle pel fitxer font", async () => {
    resetSourceMapCache();
    const stack = [
      "TypeError: cannot read properties of undefined",
      "    at Mapa (https://territori.example/assets/index-abc.js:1:87344)",
      "    at autre (https://altre.example/assets/lluny.js:1:2)",
    ].join("\n");

    const text = await symbolicateStack(stack, {
      hosts: HOSTS,
      fetchMap: async () => MAP,
    });

    expect(text.split("\n")[0]).toBe("TypeError: cannot read properties of undefined");
    expect(text).toContain("at Mapa (src/features/map/MapView.tsx:1:1)");
    // D'un altre host no se'n demana res: el marc queda tal com ha arribat.
    expect(text).toContain("at autre (https://altre.example/assets/lluny.js:1:2)");
  });

  it("demana cada mapa un sol cop i tolera que no arribi", async () => {
    resetSourceMapCache();
    let calls = 0;
    const options = {
      hosts: HOSTS,
      // Caché pròpia: aquest test mesura les crides dins d'una sola pila.
      cache: new Map<string, never>(),
      fetchMap: async () => {
        calls += 1;
        return MAP;
      },
    };
    const stack = [
      "Error: boom",
      "    at A (https://territori.example/assets/index-abc.js:1:10)",
      "    at B (https://territori.example/assets/index-abc.js:1:20)",
    ].join("\n");

    await symbolicateStack(stack, options);
    expect(calls).toBe(1);

    const down = await symbolicateStack(stack, {
      hosts: HOSTS,
      cache: new Map<string, never>(),
      fetchMap: async () => null,
    });
    expect(down).toBe(stack);
  });

  it("un mapa trencat no perd la pila original", async () => {
    resetSourceMapCache();
    const stack = "Error: boom\n    at A (https://territori.example/assets/index-abc.js:1:10)";

    expect(
      await symbolicateStack(stack, { hosts: HOSTS, fetchMap: async () => "això no és JSON" }),
    ).toBe(stack);
  });
});
