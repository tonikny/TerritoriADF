import { ACCOUNTS, ADF_PRIMARY } from "./fixtures/accounts";
import { blockThirdParty, expect, test } from "./fixtures/test";

/**
 * Recorregut 4: permisos amb sessió real i mode «veure com» (ADR 0008).
 *
 * El front amaga la secció de monitoratge; el que importa és que el backend
 * respongui 403 igualment, tant amb una sessió de coordinador com amb un admin
 * que envia les capçaleres de la vista.
 */
test.describe("recorregut 4: permisos i «veure com»", () => {
  test("un coordinador no veu ni pot cridar el monitoratge", async ({ browser, engine }) => {
    const context = await browser.newContext({
      storageState: ACCOUNTS.coordinator.storageState,
    });
    const page = await context.newPage();
    await blockThirdParty(page);

    await page.goto(`/?adf=${ADF_PRIMARY}&engine=${engine}`);
    await page.getByRole("button", { name: "Ajustos" }).click();

    await expect(page.locator("aside").getByRole("button", { name: /^Errors/ })).toHaveCount(0);
    const response = await page.request.get("/api/monitoring/overview?days=7");
    expect(response.status()).toBe(403);

    await context.close();
  });

  test("la vista pública amaga el formulari d'entrada i es pot desfer", async ({
    page,
    engine,
    panel,
  }) => {
    await page.goto(`/?adf=${ADF_PRIMARY}&engine=${engine}`);
    await page.getByRole("button", { name: "Usuaris" }).click();
    await panel.locator("#view-role").selectOption("public");

    // Com un visitant: sense formulari d'entrada i amb el selector per tornar.
    await expect(panel.getByText(/Accés a/)).toHaveCount(0);
    await expect(panel.getByText(/formulari d'entrada/)).toBeVisible();
    await expect(panel.locator("#view-role")).toHaveValue("public");

    await panel.locator("#view-role").selectOption("admin");
    await expect(panel.getByRole("button", { name: /Tanca sessió/ })).toBeVisible();
  });

  test("un voluntari veu la secció de Telegram però no la pot configurar", async ({
    browser,
    engine,
  }) => {
    const context = await browser.newContext({
      storageState: ACCOUNTS.volunteer.storageState,
    });
    const page = await context.newPage();
    await blockThirdParty(page);
    const panel = page.locator("aside");

    await page.goto(`/?adf=${ADF_PRIMARY}&engine=${engine}`);
    await page.getByRole("button", { name: "Ajustos" }).click();
    await panel.getByRole("button", { name: /Notificacions de Telegram/ }).click();

    // El seed deixa un bot connectat: només el text de lectura, cap pas de
    // l'assistent (l'enllaç d'invitació té el seu propi recorregut).
    await expect(panel.getByText(/al grup «Grup ADF»/)).toBeVisible();
    await expect(panel.getByText("Nou grup")).toHaveCount(0);

    await context.close();
  });

  test("un admin que veu com un coordinador perd el panell i l'API el limita", async ({
    page,
    engine,
  }) => {
    const panel = page.locator("aside");

    await page.goto(`/?adf=${ADF_PRIMARY}&engine=${engine}`);
    await page.getByRole("button", { name: "Usuaris" }).click();
    await panel.locator("#view-role").selectOption("coordinador");

    await page.getByRole("button", { name: "Ajustos" }).click();
    await expect(panel.getByRole("button", { name: /^Errors/ })).toHaveCount(0);

    // La capçalera és la que fa efectiva la degradació al backend.
    const status = await page.evaluate(async (adfId) => {
      const response = await fetch("/api/monitoring/overview?days=7", {
        headers: { "x-view-role": "coordinador", "x-view-adf-id": String(adfId) },
      });
      return response.status;
    }, ADF_PRIMARY);
    expect(status).toBe(403);
  });
});
