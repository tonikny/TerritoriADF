import type { Page } from "@playwright/test";

import { ACCOUNTS, ADF_PRIMARY } from "./fixtures/accounts";
import { blockThirdParty, expect, test } from "./fixtures/test";

/**
 * La fitxa de Telegram amb els camps que només surten quan Telegram respon:
 * `invite_link` i `last_failure`. L'estat es respon des del navegador perquè a
 * l'e2e el backend no pot parlar amb Telegram; el que es prova és què fa la UI
 * amb aquestes dades (el backend té els seus tests a `back/tests/`).
 */
const STATUS_URL = `**/api/adfs/${ADF_PRIMARY}/telegram/status`;

async function mockStatus(page: Page, body: unknown): Promise<void> {
  await page.route(STATUS_URL, (route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(body) }),
  );
}

/** El panell visible: `aside` a escriptori i bottomsheet a mòbil. */
function panelOf(page: Page, layout: unknown) {
  return layout === "mobile" ? page.locator("[data-bottom-sheet]") : page.locator("aside");
}

test.describe("fitxa de Telegram: enllaç d'invitació i avisos", () => {
  test("el voluntari veu l'enllaç per entrar al grup", async ({ browser, engine }, testInfo) => {
    const context = await browser.newContext({
      storageState: ACCOUNTS.volunteer.storageState,
    });
    const page = await context.newPage();
    await blockThirdParty(page);
    await mockStatus(page, {
      status: "CONFIGURAT",
      group_name: "Grup ADF",
      invite_link: "https://t.me/+e2e",
    });
    const panel = panelOf(page, testInfo.project.metadata.layout);

    await page.goto(`/?adf=${ADF_PRIMARY}&engine=${engine}`);
    await page.getByRole("button", { name: "Ajustos" }).click();
    await panel.getByRole("button", { name: /Notificacions de Telegram/ }).click();

    await expect(panel.getByText(/al grup «Grup ADF»/)).toBeVisible();
    await expect(panel.getByRole("link", { name: "Entra al grup de Telegram" })).toHaveAttribute(
      "href",
      "https://t.me/+e2e",
    );

    await context.close();
  });

  test("l'admin veu l'enllaç per compartir-lo i l'últim enviament fallit", async ({
    page,
    engine,
    panel,
  }) => {
    await mockStatus(page, {
      status: "CONFIGURAT",
      bot_username: "bot_e2e",
      bot_name: "Bot E2E",
      group_name: "Grup ADF",
      invite_link: "https://t.me/+e2e",
      last_failure: {
        code: "TELEGRAM_SEND_FAILED",
        at: "2026-12-10T09:00:00.000Z",
        message: "Forbidden: bot was kicked",
      },
    });

    await page.goto(`/?adf=${ADF_PRIMARY}&engine=${engine}`);
    await page.getByRole("button", { name: "Ajustos" }).click();
    await panel.getByRole("button", { name: /Notificacions de Telegram/ }).click();

    await expect(panel.getByRole("link", { name: "https://t.me/+e2e" })).toHaveAttribute(
      "href",
      "https://t.me/+e2e",
    );
    await expect(panel.getByText("L'últim enviament al grup ha fallat")).toBeVisible();
    await expect(panel.getByText(/Forbidden: bot was kicked/)).toBeVisible();
  });
});
