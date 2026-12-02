// Cada ruta registrada ha de sortir a la documentació (`docs/DEV.md` o `docs/OSM_SYNC.md`).
// La taula de l'API és manual: sense aquesta comprovació, el pròxim endpoint que s'afegeixi
// queda fora sense que res falli (`/api/tracking/stream` hi va faltar fins al 2/12/2026).
// Comprova el camí, no el mètode: una ruta documentada amb el mètode equivocat passa.
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { registeredUrls } from "./helpers/routes.js";

const DOCS_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../docs");

/** Documents on pot sortir una ruta: `DEV.md` (§10) i el detall OSM, que hi enllaça. */
const DOCS = ["DEV.md", "OSM_SYNC.md"];

/** Coincidència literal que no accepta una ruta més llarga (`/api/adfs` no val amb `/api/adfsX`). */
function isDocumented(url: string, text: string): boolean {
  const escaped = url.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`${escaped}(?![\\w/:=-])`).test(text);
}

describe("documentació de l'API", () => {
  it("cada ruta registrada surt a docs/DEV.md o docs/OSM_SYNC.md", async () => {
    const text = (
      await Promise.all(DOCS.map((file) => readFile(path.join(DOCS_DIR, file), "utf8")))
    ).join("\n");

    const urls = registeredUrls();
    // Sense això el test passaria igual si el registre de rutes quedés buit.
    expect(urls.length).toBeGreaterThan(10);

    const missing = urls.filter((url) => !isDocumented(url, text));
    expect(missing).toEqual([]);
  });
});
