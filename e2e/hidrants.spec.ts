import { ADF_PRIMARY, HIDRANT_PRIMARY } from "./fixtures/accounts";
import { expect, test } from "./fixtures/test";

interface HidrantsResponse {
  features: Array<{
    id: string;
    properties: { service_tags?: { observacions?: string } };
  }>;
}

/**
 * Recorregut 2: editar un hidrant, recarregar i comprovar que la mutació ha
 * arribat a la BD. És formulari + permisos + invalidació de Query + API real.
 */
test("editar un hidrant i recarregar conserva el canvi", async ({ page, engine }) => {
  const panel = page.locator("aside");
  const note = `Revisat pel test E2E ${Date.now()}`;

  await page.goto(`/?adf=${ADF_PRIMARY}&node=${HIDRANT_PRIMARY}&engine=${engine}`);
  await expect(panel.getByText("Carrer de la Prova")).toBeVisible();
  await expect(panel.getByRole("button", { name: "Compartir ubicació" })).toBeVisible();

  await panel.getByRole("button", { name: "Editar" }).click();
  await panel.getByLabel(/Observacions/).fill(note);
  await panel.getByRole("button", { name: "Guardar" }).click();
  await expect(page.getByText("Hidrant actualitzat")).toBeVisible();

  await page.reload();
  await expect(panel.getByText(note)).toBeVisible();

  const response = await page.request.get(`/api/hidrants?adf=${ADF_PRIMARY}`);
  expect(response.ok()).toBe(true);
  const body = (await response.json()) as HidrantsResponse;
  const feature = body.features.find((item) => item.id === HIDRANT_PRIMARY);
  expect(feature?.properties.service_tags?.observacions).toBe(note);
});
