import { ADF_PRIMARY, HIDRANT_PRIMARY } from "./fixtures/accounts";
import { expect, test } from "./fixtures/test";

/**
 * Recorregut 5: lectura sense xarxa.
 *
 * Es carrega el node amb connexió, es talla la xarxa i es comprova que el que
 * ja s'ha llegit continua a la pantalla i que l'avís de «Sense connexió» ix.
 *
 * Límit conegut i documentat (ADR 0023): el servei de tessel·les i la còpia
 * persistent del service worker no es proven ací, perquè en mode dev no hi ha
 * SW. Eixa part necessita un build de producció i es revisa a mà.
 */
test("la lectura continua quan el navegador es queda sense xarxa", async ({
  page,
  context,
  engine,
}) => {
  const panel = page.locator("aside");

  await page.goto(`/?adf=${ADF_PRIMARY}&node=${HIDRANT_PRIMARY}&engine=${engine}`);
  await expect(panel.getByText("Carrer de la Prova")).toBeVisible();

  await context.setOffline(true);
  await expect(page.getByText(/Sense connexió/)).toBeVisible();
  await expect(panel.getByText("Carrer de la Prova")).toBeVisible();
  await expect(panel.getByRole("button", { name: "Editar" })).toBeVisible();

  await context.setOffline(false);
  await expect(page.getByText(/Sense connexió/)).toBeHidden();
});

test("un navigator.onLine fals amb el servidor viu no mostra l'avís", async ({ page }) => {
  const panel = page.locator("aside");

  await page.goto(`/?adf=${ADF_PRIMARY}&node=${HIDRANT_PRIMARY}`);
  await expect(panel.getByText("Carrer de la Prova")).toBeVisible();

  // El navegador diu «offline» però el servidor respon: la sonda de `/api/config`
  // ha de mantenir l'estat en línia i no ha de sortir l'avís.
  const probe = page.waitForResponse((response) => response.url().includes("/api/config"));
  await page.evaluate(() => {
    Object.defineProperty(navigator, "onLine", { configurable: true, get: () => false });
    window.dispatchEvent(new Event("offline"));
  });
  await probe;
  await expect(page.getByText(/Sense connexió/)).toHaveCount(0);
  await expect(panel.getByText("Carrer de la Prova")).toBeVisible();
});
