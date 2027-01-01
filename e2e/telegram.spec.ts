import type { Page } from "@playwright/test";

import { ACCOUNTS, ADF_PRIMARY } from "./fixtures/accounts";
import { openPanelSection } from "./fixtures/navigation";
import { blockThirdParty, expect, test } from "./fixtures/test";

/**
 * La fitxa de Telegram amb el backend de debò: el seed deixa un bot connectat a
 * l'ADF de prova i `TELEGRAM_API_URL` apunta al servidor local de proves
 * (`e2e/telegramStub.ts`), que respon `getChat` amb un enllaç d'invitació.
 */
const INVITE_LINK = "https://t.me/+e2e";

/** El panell visible: `aside` a escriptori i bottomsheet a mòbil. */
function panelOf(page: Page, layout: unknown) {
  return layout === "mobile" ? page.locator("[data-bottom-sheet]") : page.locator("aside");
}

test.describe("fitxa de Telegram: enllaç d'invitació", () => {
  test("el voluntari veu l'enllaç per entrar al grup", async ({ browser, engine }, testInfo) => {
    const context = await browser.newContext({
      storageState: ACCOUNTS.volunteer.storageState,
    });
    const page = await context.newPage();
    await blockThirdParty(page);
    const panel = panelOf(page, testInfo.project.metadata.layout);

    await page.goto(`/?adf=${ADF_PRIMARY}&engine=${engine}`);
    await openPanelSection(page, "Ajustos");
    await panel.getByRole("button", { name: /Notificacions de Telegram/ }).click();

    await expect(panel.getByText(/al grup «Grup ADF»/)).toBeVisible();
    await expect(panel.getByRole("link", { name: "Entra al grup de Telegram" })).toHaveAttribute(
      "href",
      INVITE_LINK,
    );

    await context.close();
  });

  test("l'admin veu l'enllaç per compartir-lo", async ({ page, engine, panel }) => {
    await page.goto(`/?adf=${ADF_PRIMARY}&engine=${engine}`);
    await openPanelSection(page, "Ajustos");
    await panel.getByRole("button", { name: /Notificacions de Telegram/ }).click();

    await expect(panel.getByText(/Grup vinculat:/)).toBeVisible();
    await expect(panel.getByRole("link", { name: INVITE_LINK })).toHaveAttribute(
      "href",
      INVITE_LINK,
    );
  });
});
