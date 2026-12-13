import type { Page } from "@playwright/test";

import { ADF_PRIMARY, HIDRANT_PRIMARY } from "./fixtures/accounts";
import { expectAccessible } from "./fixtures/a11y";
import { expect, mapLocator, test, type MapEngine } from "./fixtures/test";

/**
 * Accessibilitat automatitzada (V8-06): `axe` sobre els quatre recorreguts
 * d'escriptori que l'usuari fa de debò (mapa, fitxa d'hidrant, escriptura d'una
 * incidència i el diàleg del manual). El bottomsheet de mòbil es mira a
 * `mobile.spec.ts`.
 *
 * Açò no substitueix la passada manual amb teclat: axe no veu si el focus es
 * perd, si una ordre de tabulació no té sentit o si el contrast d'una ortofoto
 * tapa un control.
 */

/**
 * Obre el menú contextual del mapa.
 *
 * A Leaflet es dispara un `contextmenu` sintètic al centre, perquè el clic dret
 * del navegador no sempre arriba en mode headless. A MapLibre es fa un clic dret
 * de debò, però provant diverses posicions: quan altres tests han deixat
 * incidències al centre, el punter hi cau damunt i el motor ignora el clic.
 */
async function openMapMenu(page: Page, engine: MapEngine): Promise<void> {
  const map = mapLocator(page, engine);
  await expect(map).toBeVisible();
  const menu = page.locator("aside").getByText("Què vols afegir en aquesta ubicació?");

  if (engine === "leaflet") {
    await page.evaluate(() => {
      const container = document.querySelector("#map-container .leaflet-container");
      if (!(container instanceof HTMLElement)) {
        throw new Error("No s'ha trobat el contenidor del mapa");
      }
      const rect = container.getBoundingClientRect();
      container.dispatchEvent(
        new MouseEvent("contextmenu", {
          bubbles: true,
          cancelable: true,
          button: 2,
          buttons: 2,
          clientX: rect.left + rect.width / 2,
          clientY: rect.top + rect.height / 2,
        }),
      );
    });
    await expect(menu).toBeVisible();
    return;
  }

  // Prous punts per a esquivar un marcador sense eixir de l'ADF.
  const points: Array<[number, number]> = [
    [0.2, 0.8],
    [0.8, 0.2],
    [0.15, 0.15],
    [0.85, 0.85],
    [0.5, 0.5],
  ];
  for (const [fx, fy] of points) {
    const box = await map.boundingBox();
    if (!box) {
      throw new Error("No s'ha pogut mesurar el canvas del mapa");
    }
    await page.mouse.click(box.x + box.width * fx, box.y + box.height * fy, { button: "right" });
    const opened = await menu
      .waitFor({ state: "visible", timeout: 1_500 })
      .then(() => true)
      .catch(() => false);
    if (opened) {
      return;
    }
  }
  await expect(menu).toBeVisible();
}

test.describe("accessibilitat", () => {
  test("recorregut 1: el mapa i la pestanya ADF", async ({ page, engine }) => {
    await page.goto(`/?adf=${ADF_PRIMARY}&engine=${engine}`);
    await expect(mapLocator(page, engine)).toBeVisible();
    await page.getByRole("button", { name: "ADF", exact: true }).click();
    await expect(page.locator("aside").getByLabel("Escull l'ADF")).toBeVisible();

    await expectAccessible(page, "el mapa amb la pestanya ADF");
  });

  test("recorregut 2: la fitxa d'un hidrant", async ({ page, engine }) => {
    await page.goto(`/?adf=${ADF_PRIMARY}&node=${HIDRANT_PRIMARY}&engine=${engine}`);
    await expect(page.locator("aside").getByText("Carrer de la Prova")).toBeVisible();

    // El nom del marcador arriba del spec `label`: `alt` a Leaflet i
    // `aria-label` a MapLibre. Es mira el nom accessible, no l'atribut, perquè
    // els dos motors el donen per una via diferent.
    const namedMarker =
      engine === "maplibre"
        ? page.locator("#map-container .maplibregl-marker[aria-label]").first()
        : page.locator('#map-container .leaflet-marker-icon[role="button"]').first();
    await expect(namedMarker).toHaveAccessibleName(/Hidrant/);

    await expectAccessible(page, "la fitxa del hidrant");
  });

  test("recorregut 3: el formulari d'una incidència", async ({ page, engine }) => {
    await page.goto(`/?adf=${ADF_PRIMARY}&engine=${engine}`);
    await openMapMenu(page, engine);

    const panel = page.locator("aside");
    await panel.getByText("Incidència", { exact: true }).click();
    await expect(panel.getByLabel(/Títol de la incidència/)).toBeVisible();

    await expectAccessible(page, "el formulari d'incidència");
  });

  test("recorregut 4: el diàleg del manual", async ({ page, engine }) => {
    await page.goto(`/?adf=${ADF_PRIMARY}&engine=${engine}`);
    await page.getByRole("button", { name: "Ajuda" }).click();
    await page.locator("aside").getByRole("button", { name: "Obre el manual" }).click();

    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    // El focus ha d'entrar al diàleg, no quedar-se al botó que l'ha obert.
    await expect(dialog.getByRole("button", { name: "Tanca el manual" })).toBeFocused();

    await expectAccessible(page, "el diàleg del manual");
  });
});
