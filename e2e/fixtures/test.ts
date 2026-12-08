import {
  test as base,
  expect,
  type BrowserContext,
  type Locator,
  type Page,
} from "@playwright/test";

/**
 * Fixture comuna dels recorreguts: cap test ha de sortir a la xarxa de tercers.
 *
 * Les tessel·les es responen amb un PNG d'1×1 (el mapa es munta igual, sense
 * dependre d'OpenStreetMap ni de l'ICGC), i Overpass i GraphHopper queden
 * interceptats amb una resposta buida. El push a OSM, Telegram i MQTT no
 * s'exerciten mai des d'un test.
 */
const TRANSPARENT_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=",
  "base64",
);

/** Bloqueja els serveis externs en una pàgina o en un context creat a mà. */
export async function blockThirdParty(target: Page | BrowserContext): Promise<void> {
  await target.route("**/tiles/**", (route) =>
    route.fulfill({ status: 200, contentType: "image/png", body: TRANSPARENT_PNG }),
  );
  await target.route("**/overpass**", (route) => route.fulfill({ status: 503, body: "" }));
  await target.route("**/api/route**", (route) => route.fulfill({ status: 204, body: "" }));
}

export type MapEngine = "leaflet" | "maplibre";

/**
 * Contenidor del mapa del motor que toca. El projecte de MapLibre ha de veure
 * el canvas de debò: si WebGL2 no hi és, `resolveEngine` cau a Leaflet i
 * l'asserció falla amb un missatge clar en lloc de passar en fals.
 */
export function mapLocator(page: Page, engine: MapEngine): Locator {
  return page.locator(
    engine === "maplibre"
      ? "#map-container .maplibregl-canvas"
      : "#map-container .leaflet-container",
  );
}

type Fixtures = {
  /** Motor del projecte (`metadata.engine`); per defecte, Leaflet. */
  engine: MapEngine;
  /** Panell visible: `aside` a escriptori i bottomsheet a mòbil. */
  panel: Locator;
};

export const test = base.extend<Fixtures>({
  // eslint-disable-next-line no-empty-pattern -- Playwright exigeix el patró de destructuring.
  engine: async ({}, use, testInfo) => {
    const configured = testInfo.project.metadata.engine;
    await use(configured === "maplibre" ? "maplibre" : "leaflet");
  },
  panel: async ({ page }, use, testInfo) => {
    await use(
      testInfo.project.metadata.layout === "mobile"
        ? page.locator("[data-bottom-sheet]")
        : page.locator("aside"),
    );
  },
  page: async ({ page }, use) => {
    await blockThirdParty(page);
    await use(page);
  },
});

export { expect };
