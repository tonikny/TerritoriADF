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
});
