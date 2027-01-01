import { ACCOUNTS, ADF_NEIGHBOUR, ADF_PRIMARY, E2E_PASSWORD } from "./fixtures/accounts";
import { openPanelSection } from "./fixtures/navigation";
import { expect, mapLocator, test } from "./fixtures/test";

/**
 * Recorregut 1: login → mapa → canvi d'ADF → logout → login.
 *
 * És la costura que cap test de component toca: cookie real, `/api/auth/me`,
 * proxy de Vite, frontera de l'ADF i mapa muntat en un navegador.
 *
 * Les assercions del panell es fan dins de `aside` perquè el bottomsheet de
 * mòbil també té el contingut muntat (amagat a escriptori) i els localitzadors
 * per text hi trobarien dos elements.
 */
test("la sessió, el mapa i el canvi d'ADF funcionen de punta a punta", async ({ page, engine }) => {
  const panel = page.locator("aside");

  await page.goto(`/?adf=${ADF_PRIMARY}&engine=${engine}`);

  await expect(mapLocator(page, engine)).toBeVisible();
  await expect(page.getByRole("button", { name: "Sistema", exact: true })).toBeVisible();

  // Sessió real: la targeta d'usuari i la gestió només surten amb admin.
  await openPanelSection(page, "Usuaris");
  await expect(panel.getByRole("button", { name: /Tanca sessió/ })).toBeVisible();
  await expect(panel.getByText("Gestió d'usuaris")).toBeVisible();

  // Canvi d'ADF pel selector de la pestanya ADF (no per URL). El nom ha de ser
  // exacte: a la pestanya Sistema → Usuaris hi ha un botó per cada grup d'ADF.
  await page.getByRole("button", { name: "ADF", exact: true }).click();
  await panel.getByLabel("Escull l'ADF").selectOption(String(ADF_NEIGHBOUR));
  await expect(page).toHaveTitle(/veïna/);
  await expect(page).toHaveURL(new RegExp(`adf=${ADF_NEIGHBOUR}`));

  // Logout i login pel formulari.
  await openPanelSection(page, "Usuaris");
  await panel.getByRole("button", { name: /Tanca sessió/ }).click();
  await expect(panel.getByRole("button", { name: "Inicia sessió" })).toBeVisible();

  await panel.locator("#username").fill(ACCOUNTS.admin.username);
  await panel.locator("#password").fill(E2E_PASSWORD);
  await panel.getByRole("button", { name: "Inicia sessió" }).click();
  await expect(panel.getByRole("button", { name: /Tanca sessió/ })).toBeVisible();
  await expect(panel.getByText("Gestió d'usuaris")).toBeVisible();
});
