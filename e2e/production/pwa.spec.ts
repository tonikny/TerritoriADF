import type { Page } from "@playwright/test";

import { ADF_PRIMARY, HIDRANT_PRIMARY } from "../fixtures/accounts";
import { openPanelSection } from "../fixtures/navigation";
import { expect, test } from "../fixtures/test";

interface CacheLogWindow extends Window {
  __deletedCaches?: string[];
}

/**
 * Recorregut 8: el build de producció i el service worker.
 *
 * Aquestes proves només tenen sentit contra `vite build`: en el servidor de
 * desenvolupament no hi ha service worker. Comproven el que la suite ràpida no
 * pot veure: que el precache instal·la, que una recàrrega sense xarxa arrenca
 * l'app shell i que el logout esborra les respostes privades d'API.
 */
async function waitForServiceWorker(page: Page): Promise<void> {
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  if (!(await page.evaluate(() => navigator.serviceWorker.controller !== null))) {
    // Si el worker s'ha activat després de carregar, cal una recàrrega perquè
    // controli la pàgina; el precache ja és a `CacheStorage`.
    await page.reload();
  }
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
}

test("el build de producció recarrega offline amb el precache i les dades", async ({
  page,
  context,
}) => {
  const panel = page.locator("aside");

  await page.goto(`/?adf=${ADF_PRIMARY}&node=${HIDRANT_PRIMARY}&engine=leaflet`);
  await expect(panel.getByText("Carrer de la Prova")).toBeVisible();
  await waitForServiceWorker(page);

  // La primera càrrega pot haver demanat les dades abans que el worker
  // controlés la pàgina. Amb una recàrrega, les peticions ja hi passen i
  // `NetworkFirst` deixa la còpia a `api-data`.
  await page.reload();
  await expect(panel.getByText("Carrer de la Prova")).toBeVisible();

  const precache = await page.evaluate(async () => {
    const names = await caches.keys();
    const cacheName = names.find((name) => name.startsWith("workbox-precache"));
    if (!cacheName) {
      return { count: 0, paths: [] as string[] };
    }
    const requests = await (await caches.open(cacheName)).keys();
    return {
      count: requests.length,
      paths: requests.map((request) => new URL(request.url).pathname),
    };
  });
  expect(precache.count).toBeGreaterThan(10);
  // El shell ha de ser-hi de debò, no només un precache parcial.
  expect(precache.paths).toContain("/index.html");
  expect(precache.paths.some((asset) => asset.startsWith("/assets/"))).toBe(true);

  // La lectura amb xarxa ha d'haver deixat les dades de l'ADF a `api-data`.
  await expect.poll(() => page.evaluate(() => caches.keys())).toContain("api-data");

  await context.setOffline(true);
  await page.reload();

  await expect(page.locator("#app-shell")).toBeVisible();
  await expect(page.getByText(/Sense connexió/)).toBeVisible();
  await expect(panel.getByText("Carrer de la Prova")).toBeVisible();

  await context.setOffline(false);
});

test("el logout esborra les cachés d'API i conserva el precache", async ({ page }) => {
  const panel = page.locator("aside");

  // Sense node: el panell mostra les pestanyes i no el detall d'un hidrant.
  await page.goto(`/?adf=${ADF_PRIMARY}&engine=leaflet`);
  await expect(page.getByRole("button", { name: "Informes" })).toBeVisible();
  await waitForServiceWorker(page);

  // Recàrrega amb el worker ja controlant: les consultes passen pel
  // `NetworkFirst` i queden a la caché.
  await page.reload();
  await expect(page.getByRole("button", { name: "Informes" })).toBeVisible();

  // Informes → Incidències és una lectura autenticada amb caché pròpia.
  await page.getByRole("button", { name: "Informes" }).click();
  await panel.getByRole("button", { name: /Incidències/ }).click();
  await expect.poll(() => page.evaluate(() => caches.keys())).toContain("api-incidencies");

  // Després del logout l'app torna a demanar dades anònimes i pot recrear
  // `api-*`; el que ha de passar és que les caches de la sessió s'esborrin.
  // Observem les crides reals a `caches.delete` en lloc de l'estat final.
  await page.evaluate(() => {
    const log: string[] = [];
    (window as CacheLogWindow).__deletedCaches = log;
    const original = CacheStorage.prototype.delete;
    CacheStorage.prototype.delete = function (name: string): Promise<boolean> {
      log.push(name);
      return original.call(this, name);
    };
  });

  await openPanelSection(page, "Usuaris");
  await panel.getByRole("button", { name: /Tanca sessió/ }).click();
  await expect(panel.getByRole("button", { name: "Inicia sessió" })).toBeVisible();

  await expect
    .poll(() =>
      page.evaluate(() => {
        const deleted = (window as CacheLogWindow).__deletedCaches ?? [];
        return ["api-data", "api-incidencies"].every((name) => deleted.includes(name));
      }),
    )
    .toBe(true);

  const me = await page.request.get("/api/auth/me");
  expect(me.status()).toBe(401);
  const keys = await page.evaluate(() => caches.keys());
  expect(keys.some((key) => key.startsWith("workbox-precache"))).toBe(true);
});
