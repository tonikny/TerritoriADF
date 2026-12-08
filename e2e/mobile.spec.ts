import { ADF_PRIMARY, HIDRANT_PRIMARY } from "./fixtures/accounts";
import { expect, test } from "./fixtures/test";

/**
 * Recorregut 7: el bottomsheet de mòbil.
 *
 * Per sota del breakpoint `tb` el panell lateral no existeix: les pestanyes i el
 * contingut viuen al full inferior (`[data-bottom-sheet]`). Aquests tests
 * comproven el que la suite d'escriptori no pot veure: que el full s'obri, que
 * el mapa continuï interactiu i que el contingut d'un node profund hi siga.
 */
test.describe("recorregut 7: bottomsheet mòbil", () => {
  test("la pestanya ADF obre el full i tocar el mapa el tanca", async ({ page, engine, panel }) => {
    const sheet = page.locator("[data-bottom-sheet]");
    const map = page.locator("#map-container");

    await page.goto(`/?adf=${ADF_PRIMARY}&engine=${engine}`);
    await expect(map).toBeVisible();
    await expect(sheet).toHaveAttribute("data-bottom-sheet", "closed");

    await page.getByRole("button", { name: "ADF" }).click();
    await expect(sheet).toHaveAttribute("data-bottom-sheet", "open");
    await expect(panel.getByLabel("Escull l'ADF")).toBeVisible();

    // El full ocupa la part baixa, no tota la pantalla: el mapa continua a la vista.
    const mapBox = await map.boundingBox();
    const sheetBox = await sheet.boundingBox();
    expect(mapBox).not.toBeNull();
    expect(sheetBox).not.toBeNull();
    expect(sheetBox!.height).toBeLessThan(mapBox!.height);

    // Un toc per sobre del full tanca el panell (el mapa continua interactiu).
    await map.click({ position: { x: 24, y: Math.round((mapBox!.height * 0.2) | 0) } });
    await expect(sheet).toHaveAttribute("data-bottom-sheet", "closed");
  });

  test("un node profund obre el full amb el contingut del hidrant", async ({
    page,
    engine,
    panel,
  }) => {
    const sheet = page.locator("[data-bottom-sheet]");

    await page.goto(`/?adf=${ADF_PRIMARY}&node=${HIDRANT_PRIMARY}&engine=${engine}`);
    await expect(sheet).toHaveAttribute("data-bottom-sheet", "open");
    await expect(panel.getByText("Carrer de la Prova")).toBeVisible();
    await expect(panel.getByRole("button", { name: "Editar" })).toBeVisible();
  });

  test("la pestanya d'usuari arriba al tancament de sessió", async ({ page, engine, panel }) => {
    const sheet = page.locator("[data-bottom-sheet]");

    await page.goto(`/?adf=${ADF_PRIMARY}&engine=${engine}`);
    await page.getByRole("button", { name: "Usuaris" }).click();
    await expect(sheet).toHaveAttribute("data-bottom-sheet", "open");
    await expect(panel.getByRole("button", { name: /Tanca sessió/ })).toBeVisible();
  });
});
