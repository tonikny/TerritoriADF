import { ADF_PRIMARY } from "./fixtures/accounts";
import { expect, mapLocator, test } from "./fixtures/test";

interface IncidenciesResponse {
  features: Array<{ properties: { titol: string } }>;
}

/**
 * Recorregut 3: crear una incidència amb el menú contextual del mapa i
 * veure-la a Informes. Valida el flux de creació complet, no només el cos de
 * la petició que ja prova `NovaIncidenciaForm.test.tsx`.
 */
test("crear una incidència al mapa la desa i la mostra a Informes", async ({ page, engine }) => {
  const panel = page.locator("aside");
  const title = `Fum de prova ${Date.now()}`;

  await page.goto(`/?adf=${ADF_PRIMARY}&engine=${engine}`);
  const map = mapLocator(page, engine);
  await expect(map).toBeVisible();

  if (engine === "maplibre") {
    // MapLibre escolta `contextmenu` al canvas; un clic dret real dona les
    // coordenades que el motor necessita per obrir el menú.
    const box = await map.boundingBox();
    if (!box) {
      throw new Error("No s'ha pogut mesurar el canvas del mapa");
    }
    // Fora del centre: hi ha el marcador de l'hidrant i MapLibre ignora el
    // clic dret sobre un marcador.
    await page.mouse.click(box.x + box.width * 0.35, box.y + box.height * 0.35, {
      button: "right",
    });
  } else {
    // El clic dret del navegador no sempre emet `contextmenu` en mode headless;
    // el disparem nosaltres al centre del mapa, que és dins del límit de l'ADF.
    // Ha de ser un `MouseEvent` de debò: Leaflet en lliga `clientX`/`clientY`.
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

/**
 * Recorregut 4: editar una incidència. El marcador s'arrossega sense cercle ni
 * límit (només mana el límit de l'ADF al servidor), el títol es pot canviar i
 * els dos canvis queden a la cronologia. Es prova amb els dos motors perquè
 * l'arrossegament depèn de cadascun.
 */
test("moure una incidència i canviar-ne el títol queda a la cronologia", async ({
  page,
  engine,
}) => {
  const panel = page.locator("aside");
  // Coordenades diferents per motor: dos projectes poden executar la prova alhora
  // sobre la mateixa BD i els marcadors no s'han de tapar.
  const origin = engine === "maplibre" ? { lat: 41.61, lon: 1.61 } : { lat: 41.595, lon: 1.595 };
  const title = `Incidència mòbil ${Date.now()}`;
  const newTitle = `${title} (corregida)`;

  const created = await page.request.post("/api/incidencies", {
    data: {
      titol: title,
      tipus: "GENERICA",
      prioritat: "MITJANA",
      precisio: "EXACTA",
      visibilitat: "ADF_PRIVADA",
      lat: origin.lat,
      lon: origin.lon,
      comentari: "Creada pel test de navegador.",
      adf_id: ADF_PRIMARY,
    },
  });
  expect(created.ok()).toBe(true);
  const incidencia = (await created.json()) as { id: string };

  await page.goto(`/?adf=${ADF_PRIMARY}&incidencia=${incidencia.id}&engine=${engine}`);
  await expect(mapLocator(page, engine)).toBeVisible();
  await panel.getByRole("button", { name: "Editar" }).click();
  await expect(
    panel.getByText("Pots arrossegar el marcador per corregir la ubicació"),
  ).toBeVisible();

  // Una incidència en edició no porta el cercle groc del límit d'hidrant.
  // MapLibre el pinta al canvas: allà ho cobreixen els tests de `map/core`.
  if (engine === "leaflet") {
    await expect(page.locator('#map-container path[stroke="#eab308"]')).toHaveCount(0);
  }

  // El mapa centra la incidència: el seu marcador és el més a prop del centre i
  // els d'altres proves de la mateixa BD queden més lluny.
  await expect(page.locator(".incidencia-marker").first()).toBeVisible();
  // El deep link centra la incidència amb una animació (400 ms de marge del
  // panell + 1,2 s de vol): cal deixar-la acabar abans d'arrossegar.
  await page.waitForTimeout(1700);
  const marker = (
    await page.evaluateHandle(() => {
      const container = document.querySelector("#map-container");
      if (!(container instanceof HTMLElement)) {
        throw new Error("No s'ha trobat el contenidor del mapa");
      }
      const rect = container.getBoundingClientRect();
      const centerX = rect.left + rect.width / 2;
      const centerY = rect.top + rect.height / 2;
      let best: Element | null = null;
      let bestDistance = Infinity;
      for (const element of document.querySelectorAll(".incidencia-marker")) {
        const box = element.getBoundingClientRect();
        const distance = Math.hypot(
          box.left + box.width / 2 - centerX,
          box.top + box.height / 2 - centerY,
        );
        if (distance < bestDistance) {
          bestDistance = distance;
          best = element;
        }
      }
      return best;
    })
  ).asElement();
  if (!marker) {
    throw new Error("No s'ha trobat el marcador de la incidència");
  }
  const before = await marker.boundingBox();
  if (!before) {
    throw new Error("No s'ha pogut mesurar el marcador");
  }

  // Cap a dins de l'ADF: a l'est i al sud del punt original.
  await page.mouse.move(before.x + before.width / 2, before.y + before.height / 2);
  await page.mouse.down();
  for (let step = 1; step <= 8; step += 1) {
    await page.mouse.move(
      before.x + before.width / 2 + step * 15,
      before.y + before.height / 2 + step * 10,
    );
  }
  await page.mouse.up();

  await expect
    .poll(async () => {
      const after = await marker.boundingBox();
      if (!after || !before) {
        return 0;
      }
      return Math.abs(after.x - before.x) + Math.abs(after.y - before.y);
    })
    .toBeGreaterThan(100);

  await panel.getByLabel(/Títol:/).fill(newTitle);
  await panel.getByRole("button", { name: "Guardar" }).click();
  await expect(page.getByText("Incidència actualitzada")).toBeVisible();

  await expect(panel.getByText(newTitle, { exact: true })).toBeVisible();
  await expect(panel.getByText("Ubicació actualitzada", { exact: true })).toBeVisible();

  const response = await page.request.get(`/api/incidencies/${incidencia.id}`);
  expect(response.ok()).toBe(true);
  const detail = (await response.json()) as {
    titol: string;
    lat: number;
    lon: number;
    events: Array<{ tipus_event: string }>;
  };
  expect(detail.titol).toBe(newTitle);
  expect(detail.events.map((event) => event.tipus_event)).toEqual(
    expect.arrayContaining(["CANVI_TITOL", "CANVI_UBICACIO"]),
  );
  // La posició ha canviat de debò. La retallada del límit no hi és: ho prova
  // `map/core/builders.test.ts`.
  const movedMeters = Math.hypot(detail.lat - origin.lat, detail.lon - origin.lon) * 111_320;
  expect(movedMeters).toBeGreaterThan(50);
});
