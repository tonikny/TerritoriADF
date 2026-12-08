import { test as base, expect, type BrowserContext, type Page } from "@playwright/test";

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

export const test = base.extend({
  page: async ({ page }, use) => {
    await blockThirdParty(page);
    await use(page);
  },
});

export { expect };
