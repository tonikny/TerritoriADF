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

/**
 * El mateix mapa sense `sourcesContent`: és la forma que surt del build de
 * producció (`stripSourceMapSources()`), i la que es desa a la memòria cau.
 * `loadMap` esborra aquest camp igualment, però el test fixa el contracte: la
 * traducció no en depèn.
 */
const MAP_WITHOUT_SOURCES = JSON.stringify({
  version: 3,
  sources: ["src/features/map/MapView.tsx"],
  names: [],
  mappings: "AAAA",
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

  it("reconeix els marcs de V8 amb i sense nom de funció", () => {
    expect(
      parseFrame("    at Mapa (https://territori.example/assets/index-abc.js:1:87344)"),
    ).toEqual({
      style: "v8",
      fn: "Mapa",
      url: "https://territori.example/assets/index-abc.js",
      line: 1,
      column: 87344,
    });
    expect(parseFrame("    at https://territori.example/assets/index-abc.js:3:12")).toMatchObject({
      style: "v8",
      fn: null,
      line: 3,
      column: 12,
    });
    expect(parseFrame("TypeError: boom")).toBeNull();
  });

  it("reconeix els marcs de Gecko, també anònims i sense columna", () => {
    expect(parseFrame("Mapa@https://territori.example/assets/index-abc.js:1:87344")).toEqual({
      style: "gecko",
      fn: "Mapa",
      url: "https://territori.example/assets/index-abc.js",
      line: 1,
      column: 87344,
    });
    expect(parseFrame("@https://territori.example/assets/index-abc.js:3:12")).toMatchObject({
      style: "gecko",
      fn: null,
      line: 3,
      column: 12,
    });
    // Noms que Gecko escriu tal qual, i columnes que Safari antic no dona.
    expect(
      parseFrame("Object.foo/<@https://territori.example/assets/index-abc.js:7"),
    ).toMatchObject({ style: "gecko", fn: "Object.foo/<", line: 7, column: 0 });
    // El que no és una URL nostra no s'ha de confondre amb un marc.
    expect(parseFrame("@debugger eval code:1:1")).toBeNull();
    expect(parseFrame("self-hosted")).toBeNull();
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

  it("reescriu els marcs de Gecko en el seu estil", async () => {
    resetSourceMapCache();
    const stack = [
      "Mapa@https://territori.example/assets/index-abc.js:1:87344",
      "@https://territori.example/assets/index-abc.js:1:20",
      "lluny@https://altre.example/assets/lluny.js:1:2",
    ].join("\n");

    const text = await symbolicateStack(stack, { hosts: HOSTS, fetchMap: async () => MAP });

    expect(text.split("\n")[0]).toBe("Mapa@src/features/map/MapView.tsx:1:1");
    // Marc anònim: sense nom, però amb l'`@` de Gecko.
    expect(text.split("\n")[1]).toBe("@src/features/map/MapView.tsx:1:1");
    // D'un altre host no se'n demana res: el marc queda tal com ha arribat.
    expect(text.split("\n")[2]).toBe("lluny@https://altre.example/assets/lluny.js:1:2");
  });

  it("en una pila barrejada cada marc conserva la seva forma", async () => {
    resetSourceMapCache();
    const stack = [
      "TypeError: boom",
      "    at Mapa (https://territori.example/assets/index-abc.js:1:10)",
      "altre@https://territori.example/assets/index-abc.js:1:20",
    ].join("\n");

    const text = await symbolicateStack(stack, { hosts: HOSTS, fetchMap: async () => MAP });

    expect(text.split("\n")[1]).toBe("    at Mapa (src/features/map/MapView.tsx:1:1)");
    expect(text.split("\n")[2]).toBe("altre@src/features/map/MapView.tsx:1:1");
  });

  it("tradueix encara que el mapa no porti `sourcesContent`", async () => {
    resetSourceMapCache();
    const stack = "Error: boom\n    at Mapa (https://territori.example/assets/index-abc.js:1:10)";

    const text = await symbolicateStack(stack, {
      hosts: HOSTS,
      fetchMap: async () => MAP_WITHOUT_SOURCES,
    });

    expect(text.split("\n")[1]).toBe("    at Mapa (src/features/map/MapView.tsx:1:1)");
  });

  it("un mapa trencat no perd la pila original", async () => {
    resetSourceMapCache();
    const stack = "Error: boom\n    at A (https://territori.example/assets/index-abc.js:1:10)";

    expect(
      await symbolicateStack(stack, { hosts: HOSTS, fetchMap: async () => "això no és JSON" }),
    ).toBe(stack);
  });
});
