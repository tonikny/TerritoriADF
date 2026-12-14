import type { Locator, Page } from "@playwright/test";

import { ADF_PRIMARY, E2E_PASSWORD, HIDRANT_PRIMARY } from "./fixtures/accounts";
import { expectAccessible } from "./fixtures/a11y";
import { expect, mapLocator, test, type MapEngine } from "./fixtures/test";

/**
 * Accessibilitat automatitzada (V8-06): `axe` sobre les pantalles d'escriptori
 * que l'usuari fa de debò (mapa, fitxa d'hidrant, escriptura d'una incidència,
 * Informes, Ajustos, monitoratge, Ajuda, Seguiment, Usuaris i el diàleg del
 * manual). Les seccions
 * plegables s'obren abans d'escanejar: el contingut tancat no es pinta. El
 * bottomsheet de mòbil es mira a `mobile.spec.ts`.
 *
 * Açò no substitueix la passada manual amb teclat: axe no veu si el focus es
 * perd, si una ordre de tabulació no té sentit o si el contrast d'una ortofoto
 * tapa un control.
 */

/** Obre una secció plegable del panell pel títol (pot portar un comptador al darrere). */
async function openSection(panel: Locator, title: string): Promise<void> {
  const header = panel.getByRole("button", { name: new RegExp(`^${title}`) }).first();
  await expect(header).toBeVisible();
  if ((await header.getAttribute("aria-expanded")) !== "true") {
    await header.click();
  }
  await expect(header).toHaveAttribute("aria-expanded", "true");
}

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

  test("recorregut 3: el formulari d'una incidència", async ({ page, engine }, testInfo) => {
    await page.goto(`/?adf=${ADF_PRIMARY}&engine=${engine}`);
    await openMapMenu(page, engine);

    const panel = page.locator("aside");
    await panel.getByText("Incidència", { exact: true }).click();
    await expect(panel.getByLabel(/Títol de la incidència/)).toBeVisible();

    await expectAccessible(page, "el formulari d'incidència");

    // En desar, el toast ha d'arribar tot sol al lector: el contenidor hi posa
    // `role="alert"`. Es mira el nom accessible, no la classe del contenidor.
    await panel
      .getByLabel(/Títol de la incidència/)
      .fill(`Incidència d'accessibilitat (${testInfo.project.name})`);
    await panel.getByLabel(/Observacions inicials/).fill("Provat pel test d'accessibilitat.");
    await panel.getByRole("button", { name: "Reportar Incidència" }).click();
    await expect(
      page.getByRole("alert").filter({ hasText: "Incidència reportada amb èxit!" }),
    ).toBeVisible();
  });

  test("el formulari d'un ADF nou marca els camps buits", async ({ page, engine }) => {
    await page.goto(`/?adf=${ADF_PRIMARY}&engine=${engine}`);
    await page.getByRole("button", { name: "ADF", exact: true }).click();
    const panel = page.locator("aside");
    await panel.getByRole("button", { name: "+ Nova" }).click();
    await expect(panel.getByText("Nova ADF")).toBeVisible();

    // Enviament buit: no s'ha de crear res i els tres camps queden marcats.
    await panel.getByRole("button", { name: "Crear", exact: true }).click();

    const numero = panel.getByLabel(/Número d'ADF/);
    const nom = panel.getByLabel(/^Nom:/);
    const relacions = panel.getByLabel(/Relacions OSM/);
    await expect(numero).toHaveAttribute("aria-invalid", "true");
    await expect(nom).toHaveAttribute("aria-invalid", "true");
    await expect(relacions).toHaveAttribute("aria-invalid", "true");

    // El focus va al primer camp del formulari amb error.
    await expect(numero).toBeFocused();
    expect(await numero.getAttribute("aria-describedby")).toBe("adf-numero-error");
    await expect(panel.locator("#adf-numero-error")).toHaveText(/entre 1 i 999/);
    // El text d'ajut també es descriu, abans que l'error.
    expect(await relacions.getAttribute("aria-describedby")).toBe(
      "adf-relations-hint adf-relations-error",
    );
    await expect(panel.getByText("Nova ADF")).toBeVisible();
  });

  test("el canvi de contrasenya marca les dues que no coincideixen", async ({ page, engine }) => {
    await page.goto(`/?adf=${ADF_PRIMARY}&engine=${engine}`);
    await page.getByRole("button", { name: "Usuaris", exact: true }).click();
    const panel = page.locator("aside");

    // L'admin no té ADF: el seu usuari és al grup «Sense ADF», que neix plegat.
    await panel.getByRole("button", { name: /^Sense ADF/ }).click();
    const selfRow = panel.getByText("admin", { exact: true }).locator("../..");
    await selfRow.getByRole("button", { name: "Editar l'usuari" }).click();
    await expect(panel.getByText("Canviar contrasenya · admin")).toBeVisible();

    const current = panel.getByLabel(/Contrasenya actual/);
    const next = panel.getByLabel(/^Nova contrasenya/);
    const repeat = panel.getByLabel(/Repeteix la nova contrasenya/);
    await current.fill(E2E_PASSWORD);
    await next.fill("nova-segura-2026");
    await repeat.fill("nova-segura-2027");

    // Les dues noves no coincideixen: no s'ha d'enviar res al servidor.
    await panel.getByRole("button", { name: "Guardar", exact: true }).click();

    await expect(repeat).toHaveAttribute("aria-invalid", "true");
    await expect(next).not.toHaveAttribute("aria-invalid", "true");
    await expect(repeat).toBeFocused();
    expect(await repeat.getAttribute("aria-describedby")).toBe("repeat-password-error");
    await expect(panel.locator("#repeat-password-error")).toHaveText(/no coincideixen/);
    await expect(panel.getByText("Contrasenya actualitzada")).toHaveCount(0);
  });

  test("la pestanya Seguiment", async ({ page, engine }) => {
    await page.goto(`/?adf=${ADF_PRIMARY}&engine=${engine}`);
    await page.getByRole("button", { name: "Seguiment", exact: true }).click();
    const panel = page.locator("aside");
    await expect(panel.getByText("Seguiment OwnTracks")).toBeVisible();
    await openSection(panel, "Usuaris connectats");
    await openSection(panel, "Seguiment compartit");

    await expectAccessible(page, "Seguiment");
  });

  test("la pestanya Usuaris", async ({ page, engine }) => {
    await page.goto(`/?adf=${ADF_PRIMARY}&engine=${engine}`);
    await page.getByRole("button", { name: "Usuaris", exact: true }).click();
    const panel = page.locator("aside");
    await expect(panel.getByRole("button", { name: /Tanca sessió/ })).toBeVisible();
    await expect(panel.getByText("Gestió d'usuaris")).toBeVisible();

    await expectAccessible(page, "Usuaris");
  });

  test("les llistes d'Informes", async ({ page, engine }) => {
    await page.goto(`/?adf=${ADF_PRIMARY}&engine=${engine}`);
    await page.getByRole("button", { name: "Informes" }).click();
    const panel = page.locator("aside");
    await openSection(panel, "Hidrants");
    await openSection(panel, "Incidències");
    // La llista arriba de l'informe; sense esperar-la s'escanejaria el buit.
    await expect(panel.getByText("Carrer de la Prova")).toBeVisible();

    await expectAccessible(page, "Informes");
  });

  test("els Ajustos", async ({ page, engine }) => {
    await page.goto(`/?adf=${ADF_PRIMARY}&engine=${engine}`);
    await page.getByRole("button", { name: "Ajustos" }).click();
    const panel = page.locator("aside");
    for (const title of ["Aparença", "Motor de mapa", "Notificacions de Telegram"]) {
      await openSection(panel, title);
    }

    await expectAccessible(page, "Ajustos");
  });

  test("el panell de monitoratge", async ({ page, engine }) => {
    await page.goto(`/?adf=${ADF_PRIMARY}&engine=${engine}`);
    await page.getByRole("button", { name: "Ajustos" }).click();
    const panel = page.locator("aside");
    for (const title of ["Errors", "Accessos", "Resum"]) {
      await openSection(panel, title);
    }
    // Els filtres només surten amb les dades carregades.
    await expect(panel.getByLabel("Filtra els errors per estat")).toBeVisible();
    await expect(panel.getByLabel("Filtra els accessos per resultat")).toBeVisible();
    await expect(panel.getByLabel("Període del resum")).toBeVisible();

    await expectAccessible(page, "el panell de monitoratge");
  });

  test("l'Ajuda", async ({ page, engine }) => {
    await page.goto(`/?adf=${ADF_PRIMARY}&engine=${engine}`);
    await page.getByRole("button", { name: "Ajuda" }).click();
    const panel = page.locator("aside");
    await openSection(panel, "Llegenda");
    await expect(panel.getByText(/Operatiu \(revisat/)).toBeVisible();

    await expectAccessible(page, "Ajuda");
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
