import { ADF_PRIMARY } from "./fixtures/accounts";
import { expect, test } from "./fixtures/test";

interface IncidenciesResponse {
  features: Array<{ properties: { titol: string } }>;
}

/**
 * Recorregut 3: crear una incidència amb el menú contextual del mapa i
 * veure-la a Informes. Valida el flux de creació complet, no només el cos de
 * la petició que ja prova `NovaIncidenciaForm.test.tsx`.
 */
test("crear una incidència al mapa la desa i la mostra a Informes", async ({ page }) => {
  const panel = page.locator("aside");
  const title = `Fum de prova ${Date.now()}`;

  await page.goto(`/?adf=${ADF_PRIMARY}&engine=leaflet`);
  const map = page.locator("#map-container .leaflet-container");
  await expect(map).toBeVisible();

  // El clic dret del navegador no sempre emet `contextmenu` en mode headless;
  // el disparem nosaltres al centre del mapa, que és dins del límit de l'ADF.
  // Ha de ser un `MouseEvent` de debò: Leaflet en llig `clientX`/`clientY`.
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

  await expect(panel.getByText("Què vols afegir en aquesta ubicació?")).toBeVisible();
  await panel.getByText("Incidència", { exact: true }).click();

  await panel.getByLabel(/Títol de la incidència/).fill(title);
  await panel.getByLabel(/Observacions inicials/).fill("Provat pel test de navegador.");
  await panel.getByRole("button", { name: "Reportar Incidència" }).click();
  await expect(page.getByText("Incidència reportada amb èxit!")).toBeVisible();

  const response = await page.request.get(`/api/incidencies?adf=${ADF_PRIMARY}`);
  expect(response.ok()).toBe(true);
  const body = (await response.json()) as IncidenciesResponse;
  expect(body.features.some((feature) => feature.properties.titol === title)).toBe(true);

  await page.getByRole("button", { name: "Informes" }).click();
  await panel.getByRole("button", { name: /Incidències/ }).click();
  await expect(panel.getByText(title)).toBeVisible();
});
