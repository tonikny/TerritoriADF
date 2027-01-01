import { ADF_PRIMARY, HIDRANT_PRIMARY } from "./fixtures/accounts";
import { expectAccessible } from "./fixtures/a11y";
import { openPanelSection } from "./fixtures/navigation";
import { HIDRANTS_PER_PUSH, seedPushAdf, withPushSlot } from "./fixtures/push";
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

    await page.getByRole("button", { name: "ADF", exact: true }).click();
    await expect(sheet).toHaveAttribute("data-bottom-sheet", "open");
    await expect(panel.getByLabel("Escull l'ADF")).toBeVisible();

    // El full ocupa la part baixa, no tota la pantalla: el mapa continua a la vista.
    const mapBox = await map.boundingBox();
    const sheetBox = await sheet.boundingBox();
    expect(mapBox).not.toBeNull();
    expect(sheetBox).not.toBeNull();
    expect(sheetBox!.height).toBeLessThan(mapBox!.height);

    // Un toc per sobre del full tanca el panell (el mapa continua interactiu).
    // Es prova en dos punts: una notificació d'un job d'OSM d'un altre projecte
    // pot estar al damunt del primer i menjar-se el toc.
    const points: Array<[number, number]> = [
      [0.08, 0.35],
      [0.5, 0.25],
    ];
    for (const [fx, fy] of points) {
      await map.click({
        position: {
          x: Math.round(mapBox!.width * fx),
          y: Math.round(mapBox!.height * fy),
        },
      });
      const closed = await expect(sheet)
        .toHaveAttribute("data-bottom-sheet", "closed", { timeout: 2_000 })
        .then(() => true)
        .catch(() => false);
      if (closed) {
        break;
      }
    }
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

  test("el push d'OSM es veu i es pot seguir dins del full inferior", async ({
    page,
    engine,
    panel,
  }, testInfo) => {
    // Pot tocar esperar el torn del push i després els 8 s del job.
    test.setTimeout(120_000);
    const adfId = await seedPushAdf(page.request, testInfo.project.name, testInfo.retry);

    await withPushSlot(async () => {
      await page.goto(`/?adf=${adfId}&engine=${engine}`);
      await page.getByRole("button", { name: "ADF", exact: true }).click();
      // `panel` és el full inferior en aquest projecte: si el contingut es veu,
      // és que el panell d'OSM és dins del full.
      await expect(panel).toHaveAttribute("data-bottom-sheet", "open");

      await expect(panel.getByText("Nous locals")).toBeVisible();
      await panel.getByText("Sel·leccionar tot").click();
      await panel.getByRole("button", { name: `Pujar (${HIDRANTS_PER_PUSH})` }).click();

      await expect(panel.getByRole("status")).toHaveText(/Pujant a OSM/);
      const bar = panel.getByRole("progressbar", { name: "Progrés del push" });
      await expect(bar).toBeVisible();
      await expect(bar).toHaveAttribute("aria-valuemax", String(HIDRANTS_PER_PUSH));
      await expect(panel.getByRole("button", { name: "Baixar d'OSM" })).toBeDisabled();

      // El full continua obert mentre el job corre: no tapa el progrés.
      await expect(panel).toHaveAttribute("data-bottom-sheet", "open");

      // 8 s de push a l'OSM de proves; el marge és per a l'asserció.
      await expect(panel.getByRole("status")).toHaveCount(0, { timeout: 15_000 });
      await expect(panel.getByRole("button", { name: "Baixar d'OSM" })).toBeEnabled();
    });
  });

  test("la pestanya d'usuari arriba al tancament de sessió", async ({ page, engine, panel }) => {
    const sheet = page.locator("[data-bottom-sheet]");

    await page.goto(`/?adf=${ADF_PRIMARY}&engine=${engine}`);
    await openPanelSection(page, "Usuaris");
    await expect(sheet).toHaveAttribute("data-bottom-sheet", "open");
    await expect(panel.getByRole("button", { name: /Tanca sessió/ })).toBeVisible();
  });
});

/**
 * Accessibilitat del bottomsheet (V8-06): `axe` sobre el full obert, que és el
 * que veu el mòbil de debò. Les pantalles d'escriptori són a
 * `a11y.spec.ts` i no poden cobrir aquest panell, que a escriptori no existeix.
 */
test.describe("accessibilitat del bottomsheet", () => {
  test("la pestanya ADF amb el full obert", async ({ page, engine, panel }) => {
    await page.goto(`/?adf=${ADF_PRIMARY}&engine=${engine}`);
    await page.getByRole("button", { name: "ADF", exact: true }).click();
    await expect(panel).toHaveAttribute("data-bottom-sheet", "open");
    await expect(panel.getByLabel("Escull l'ADF")).toBeVisible();

    await expectAccessible(page, "el bottomsheet amb la pestanya ADF");
  });

  test("la fitxa del hidrant amb el full obert", async ({ page, engine, panel }) => {
    await page.goto(`/?adf=${ADF_PRIMARY}&node=${HIDRANT_PRIMARY}&engine=${engine}`);
    await expect(panel).toHaveAttribute("data-bottom-sheet", "open");
    await expect(panel.getByText("Carrer de la Prova")).toBeVisible();

    await expectAccessible(page, "el bottomsheet amb la fitxa del hidrant");
  });
});
