import { ADF_PRIMARY } from "./fixtures/accounts";
import { expect, mapLocator, test } from "./fixtures/test";

interface PuntInteres {
  id: string;
  adf_id: number;
  titol: string;
  descripcio: string | null;
  icona: string;
  lat: number;
  lon: number;
  visibilitat: string;
}

async function openContextMenu(
  page: import("@playwright/test").Page,
  engine: "leaflet" | "maplibre",
): Promise<void> {
  const map = mapLocator(page, engine);
  if (engine === "maplibre") {
    const box = await map.boundingBox();
    if (!box) {
      throw new Error("No s'ha pogut mesurar el canvas del mapa");
    }
    await page.mouse.click(box.x + box.width * 0.35, box.y + box.height * 0.35, {
      button: "right",
    });
    return;
  }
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
}

function ringCentre(ring: import("@playwright/test").Locator) {
  return ring
    .boundingBox()
    .then((box) => (box ? { x: box.x + box.width / 2, y: box.y + box.height / 2 } : null));
}

/**
 * Recorregut de punts d'interès: crear-los des del mapa, veure'ls a la capa i
 * als informes, canviar-ne els títols i esborrar-los. Es prova als dos motors.
 */
test("crear un punt d'interès, veure'l a Informes, editar-lo i esborrar-lo", async ({
  page,
  engine,
  panel,
}) => {
  const title = `Presa de prova ${engine} ${Date.now()}`;
  const newTitle = `${title} (revisada)`;

  await page.goto(`/?adf=${ADF_PRIMARY}&engine=${engine}`);
  await expect(mapLocator(page, engine)).toBeVisible();
  await openContextMenu(page, engine);

  await expect(panel.getByText("Què vols afegir en aquesta ubicació?")).toBeVisible();
  await panel.getByRole("button", { name: /Punt d'interès/ }).click();
  await panel.getByLabel(/Títol del punt d'interès/).fill(title);
  await panel.locator('label[title="Aigua"]').click();
  await panel.getByLabel(/Descripció/).fill("Presa de prova per al navegador.");
  await panel.getByRole("button", { name: "Crea el punt" }).click();
  await expect(page.getByText("Punt d'interès creat")).toBeVisible();

  const listResponse = await page.request.get(`/api/punts-interes?adf=${ADF_PRIMARY}`);
  expect(listResponse.ok()).toBe(true);
  const list = (await listResponse.json()) as PuntInteres[];
  const created = list.find((punt) => punt.titol === title);
  expect(created).toBeDefined();
  expect(created).toMatchObject({
    adf_id: ADF_PRIMARY,
    descripcio: "Presa de prova per al navegador.",
    icona: "💧",
    visibilitat: "ADF_PRIVADA",
  });
  const id = created!.id;

  // Capa de nodes: amagar i tornar a mostrar els punts, i ensenyar els títols.
  await page.getByRole("button", { name: "Capes del mapa" }).click();
  const puntsCheckbox = page.getByRole("checkbox", { name: "Punts d'interès", exact: true });
  await expect(puntsCheckbox).toBeChecked();
  await puntsCheckbox.uncheck();
  await expect(page.locator(".punt-interes-marker")).toHaveCount(0);
  await puntsCheckbox.check();
  await page.getByRole("checkbox", { name: "Títols dels punts d'interès" }).check();
  const marker = page.locator(".punt-interes-marker", { hasText: title });
  // Per sota del llindar de zoom el títol surt en passar el ratolí per damunt
  // del pin (a baix del marcador); el text ja és al DOM des del primer moment.
  const box = await marker.boundingBox();
  if (box) {
    await page.mouse.move(box.x + box.width / 2, box.y + box.height - 8);
  }
  await expect(marker.locator(".marker-titol")).toBeVisible();
  // El títol és llarg: en prémer el marcador es mostra sencer.
  await marker.dispatchEvent("pointerdown");
  await expect(marker.locator(".marker-titol-full")).toBeVisible();
  await marker.dispatchEvent("pointerup");
  await page.getByRole("button", { name: "Capes del mapa" }).click();

  // Informes: cerca i obertura del punt.
  await page.getByRole("button", { name: "Informes", exact: true }).click();
  await panel.getByRole("button", { name: /Punts d'interès/ }).click();
  const search = panel.getByLabel(/Cerca punts d'interès/);
  await search.fill(title);
  const row = panel.getByRole("button", {
    name: new RegExp(title.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")),
  });
  await expect(row).toBeVisible();
  await row.click();
  await expect(panel.getByText(title)).toBeVisible();
  await expect(panel.getByText("Presa de prova per al navegador.")).toBeVisible();

  // Edició: títol i icona.
  await panel.getByRole("button", { name: "Editar" }).click();
  await expect(
    panel.getByText("Pots arrossegar el marcador per corregir la ubicació del punt d'interès"),
  ).toBeVisible();
  await panel.getByLabel(/Títol del punt d'interès/).fill(newTitle);
  await panel.locator('label[title="Trobada"]').click();
  await panel.getByRole("button", { name: "Guardar" }).click();
  await expect(page.getByText("Punt d'interès actualitzat")).toBeVisible();
  await expect(panel.getByText(newTitle)).toBeVisible();

  const detailResponse = await page.request.get(`/api/punts-interes/${id}`);
  expect(detailResponse.ok()).toBe(true);
  const detail = (await detailResponse.json()) as PuntInteres;
  expect(detail).toMatchObject({ titol: newTitle, icona: "🤝" });

  // Esborrar: botó dins l'edició, confirmació i fitxa tancada.
  await panel.getByRole("button", { name: "Editar" }).click();
  page.once("dialog", (dialog) => {
    void dialog.accept();
  });
  await panel.getByRole("button", { name: "Esborrar punt" }).click();
  await expect(page.getByText("Punt d'interès esborrat")).toBeVisible();
  const deleted = await page.request.get(`/api/punts-interes/${id}`);
  expect(deleted.status()).toBe(404);
});

/**
 * Regressió de l'enllaç `?punt=`: la llista de l'ADF queda retinguda mentre el
 * detall respon; la fitxa s'ha d'obrir igualment. Després es prova
 * d'arrossegar el marcador en edició i que la posició nova es desa.
 */
test("l'enllaç ?punt= obre el punt mentre la llista carrega i el marcador es pot arrossegar", async ({
  page,
  engine,
  panel,
}) => {
  const origin = engine === "maplibre" ? { lat: 41.61, lon: 1.61 } : { lat: 41.595, lon: 1.595 };
  const title = `Punt deep link ${engine} ${Date.now()}`;
  const created = await page.request.post(`/api/punts-interes?adf=${ADF_PRIMARY}`, {
    data: {
      titol: title,
      descripcio: "Creada pel test de navegador.",
      icona: "📌",
      lat: origin.lat,
      lon: origin.lon,
    },
  });
  expect(created.ok()).toBe(true);
  const punt = (await created.json()) as PuntInteres;

  let releaseList!: () => void;
  const listGate = new Promise<void>((resolve) => {
    releaseList = resolve;
  });
  const listPattern = /\/api\/punts-interes\?adf=/;
  await page.route(listPattern, async (route) => {
    await listGate;
    await route.continue();
  });

  await page.goto(`/?adf=${ADF_PRIMARY}&punt=${punt.id}&engine=${engine}`);
  await expect(mapLocator(page, engine)).toBeVisible();
  await expect(panel.getByText(title)).toBeVisible();
  await expect(panel.getByRole("button", { name: "Editar" })).toBeVisible();
  releaseList();
  await page.unroute(listPattern);

  await panel.getByRole("button", { name: "Editar" }).click();
  const ring = page.locator(".hydrant-ring");
  await expect(ring).toBeVisible();

  const mapBox = await page.locator("#map-container").boundingBox();
  if (!mapBox) {
    throw new Error("No s'ha pogut mesurar el contenidor del mapa");
  }
  const mapCentre = { x: mapBox.x + mapBox.width / 2, y: mapBox.y + mapBox.height / 2 };
  await expect
    .poll(
      async () => {
        const centre = await ringCentre(ring);
        return centre
          ? Math.hypot(centre.x - mapCentre.x, centre.y - mapCentre.y)
          : Number.POSITIVE_INFINITY;
      },
      { timeout: 10_000, intervals: [100, 250, 500] },
    )
    .toBeLessThan(20);

  let previousCentre: { x: number; y: number } | null = null;
  await expect
    .poll(
      async () => {
        const centre = await ringCentre(ring);
        const moved =
          centre && previousCentre
            ? Math.hypot(centre.x - previousCentre.x, centre.y - previousCentre.y)
            : Number.POSITIVE_INFINITY;
        previousCentre = centre;
        return moved;
      },
      { timeout: 3_000, intervals: [100, 250, 500] },
    )
    .toBeLessThan(0.5);

  const start = await ringCentre(ring);
  if (!start) {
    throw new Error("No s'ha pogut mesurar el marcador");
  }
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  for (let step = 1; step <= 8; step += 1) {
    await page.mouse.move(start.x + step * 15, start.y + step * 10);
  }
  await page.mouse.up();

  await expect
    .poll(
      async () => {
        const centre = await ringCentre(ring);
        return centre ? Math.abs(centre.x - start.x) + Math.abs(centre.y - start.y) : 0;
      },
      { timeout: 5_000 },
    )
    .toBeGreaterThan(100);

  await panel.getByRole("button", { name: "Guardar" }).click();
  await expect(page.getByText("Punt d'interès actualitzat")).toBeVisible();

  const detailResponse = await page.request.get(`/api/punts-interes/${punt.id}`);
  expect(detailResponse.ok()).toBe(true);
  const detail = (await detailResponse.json()) as PuntInteres;
  const movedMeters = Math.hypot(detail.lat - origin.lat, detail.lon - origin.lon) * 111_320;
  expect(movedMeters).toBeGreaterThan(50);
});
