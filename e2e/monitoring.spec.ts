import type { Page } from "@playwright/test";

import { ADF_PRIMARY } from "./fixtures/accounts";
import { openPanelSection } from "./fixtures/navigation";
import { expect, test } from "./fixtures/test";

interface ErrorPayload {
  code?: string;
  requestId?: string;
}

interface ClientIssue {
  id: number;
  origin: string;
  code: string;
  route: string;
  message: string | null;
  top_frame: string | null;
}

interface ClientEvent {
  request_id: string | null;
  stack: string | null;
}

async function listClientIssues(page: Page): Promise<ClientIssue[]> {
  const response = await page.request.get(
    new URL("/api/monitoring/issues?limit=50", page.url()).toString(),
  );
  expect(response.ok(), `${response.status()} ${await response.text()}`).toBe(true);
  const body = (await response.json()) as { issues: ClientIssue[] };
  return body.issues;
}

/**
 * Fila del panell pel títol exacte. `hasText` és substring i una ruta com
 * `/api/e2e/boom/chromium` també casaria amb `/api/e2e/boom/chromium-maplibre`.
 */
function issueItem(page: Page, title: string) {
  return page
    .getByRole("listitem")
    .filter({ has: page.getByText(title, { exact: true }) })
    .first();
}

/**
 * Casos de Leaflet del període, sumats de l'overview. És el mateix número que
 * pinta el bloc «Motors de mapa» del resum.
 */
async function leafletCases(page: Page): Promise<number> {
  const response = await page.request.get("/api/monitoring/overview?days=7");
  expect(response.ok(), `${response.status()} ${await response.text()}`).toBe(true);
  const body = (await response.json()) as { leaflet: Array<{ count: number }> };
  return body.leaflet.reduce((sum, row) => sum + row.count, 0);
}

async function clientEvents(page: Page, issueId: number): Promise<ClientEvent[]> {
  const response = await page.request.get(
    new URL(`/api/monitoring/issues/${issueId}/events?limit=10`, page.url()).toString(),
  );
  expect(response.ok()).toBe(true);
  const body = (await response.json()) as { events: ClientEvent[] };
  return body.events;
}

/**
 * Un reintent del CI o un servidor reutilitzat comparteixen la mateixa BD. Si
 * una passada anterior va deixar el 500 ignorat, el primer `boom` no el reobre
 * (és la semàntica de l'ADR 0026) i el recorregut començaria sense el seu element.
 * El normalitzem per API perquè cada passada arrenqui en estat obert.
 */
async function reopenBoomIssue(page: Page, route: string): Promise<number> {
  const response = await page.request.get("/api/monitoring/issues?limit=50");
  expect(response.ok()).toBe(true);
  const body = (await response.json()) as {
    issues: Array<{ id: number; route: string; status: string }>;
  };
  const issue = body.issues.find((candidate) => candidate.route === route);
  if (!issue) {
    throw new Error("El 500 no ha creat cap error agrupat");
  }
  if (issue.status === "open") {
    return issue.id;
  }

  const patched = await page.request.patch(`/api/monitoring/issues/${issue.id}`, {
    data: { status: "open" },
  });
  expect(patched.ok()).toBe(true);
  return issue.id;
}

/**
 * Recorregut 6: el 500 provocat arriba al panell i l'estat de l'error es pot
 * canviar des de la interfície.
 *
 * És l'única prova que creua la cadena sencera del monitoratge en un navegador:
 * error → `plugins/errors` → `monitoring_issues` → API → panell. També fixa la
 * semàntica de l'ADR 0026: un resolt es reobre sol i un ignorat no.
 */
test("un 500 provocat arriba al panell i es pot resoldre i ignorar", async ({
  page,
  engine,
}, testInfo) => {
  // Ruta única per projecte: els dos navegadors comparteixen BD i no s'han de
  // trepitjar l'estat del mateix error agrupat.
  const boomRoute = `/api/e2e/boom/${testInfo.project.name}`;
  const boom = await page.request.get(boomRoute);
  expect(boom.status()).toBe(500);
  const payload = (await boom.json()) as ErrorPayload;
  expect(payload.code).toBe("INTERNAL_ERROR");
  expect(payload.requestId).toMatch(/^[A-Za-z0-9._-]{8,64}$/);
  const issueId = await reopenBoomIssue(page, boomRoute);
  // El motor mostreja ocurrències (no en desa una de cada 500), així que el
  // `requestId` d'aquest boom pot no haver-se desat. Comprovem la referència de
  // l'ocurrència més recent que l'API sí que té.
  const storedResponse = await page.request.get(`/api/monitoring/issues/${issueId}/events?limit=1`);
  expect(storedResponse.ok()).toBe(true);
  const storedBody = (await storedResponse.json()) as {
    events: Array<{ request_id: string | null }>;
  };
  const storedRef = storedBody.events[0]?.request_id ?? "";
  expect(storedRef).toMatch(/^[A-Za-z0-9._-]{8,64}$/);

  await page.goto(`/?adf=${ADF_PRIMARY}&engine=${engine}`);
  await openPanelSection(page, "Ajustos");
  await page.getByRole("button", { name: /^Errors/ }).click();

  const item = issueItem(page, `GET ${boomRoute}`);
  await expect(item).toBeVisible();
  await expect(item.getByText(/INTERNAL_ERROR/)).toBeVisible();

  // «Veure» desplega les ocurrències amb el requestId per creuar-les amb el log.
  await item.getByRole("button", { name: "Veure" }).click();
  await expect(item.getByText(storedRef.slice(0, 8))).toBeVisible();

  // Resoldre'l el trau del filtre «Oberts».
  await item.getByRole("button", { name: "Resoldre" }).click();
  await expect(item).toHaveCount(0);

  // Un error resolt que torna a passar es reobre sol (ADR 0026).
  expect((await page.request.get(boomRoute)).status()).toBe(500);
  await page.reload();
  await openPanelSection(page, "Ajustos");
  await page.getByRole("button", { name: /^Errors/ }).click();
  const reopened = issueItem(page, `GET ${boomRoute}`);
  await expect(reopened).toBeVisible();
  await expect(reopened.getByRole("button", { name: "Resoldre" })).toBeVisible();

  // Ignorar sí que és permanent: no torna a sonar i el botó canvia a «Reobrir».
  await reopened.getByRole("button", { name: "Ignorar" }).click();
  await expect(reopened).toHaveCount(0);
  await page.getByLabel("Filtra els errors per estat").selectOption("all");
  const ignored = issueItem(page, `GET ${boomRoute}`);
  await expect(ignored.getByRole("button", { name: "Reobrir" })).toBeVisible();
  await expect(ignored.getByRole("button", { name: "Ignorar" })).toHaveCount(0);
});

/**
 * Recorregut 9: un error de JavaScript de debò, del navegador al panell.
 *
 * El 500 del recorregut anterior és del servidor. Aquest dispara una excepció
 * al navegador, espera el `POST /api/client-errors` (204 amb `x-request-id`),
 * comprova que la cua l'ha desat com a `client` amb la pila i obre el panell
 * per veure'l amb la referència creuada.
 *
 * La ruta és única per execució i projecte: el fingerprint del client no es
 * barreja entre navegadors ni amb una passada anterior sobre una BD reutilitzada
 * (el config de dev reutilitza servidors si ja són engegats).
 */
test("un error de JavaScript real arriba al panell com a error del navegador", async ({
  page,
  engine,
}, testInfo) => {
  const runId = Date.now().toString(36);
  const route = `/e2e-client-${testInfo.project.name}-${runId}`;
  const message = `Error E2E del navegador (${testInfo.project.name}, ${runId})`;

  await page.goto(`/?adf=${ADF_PRIMARY}&engine=${engine}`);
  await expect(page.getByRole("button", { name: "Sistema", exact: true })).toBeVisible();

  const responsePromise = page.waitForResponse(
    (response) =>
      response.url().includes("/api/client-errors") && response.request().method() === "POST",
  );
  await page.evaluate(
    ({ nextRoute, text }) => {
      // El reporter llegeix `location.pathname` en el moment de l'error: la
      // ruta fictícia fa que el fingerprint sigui únic i identificable.
      history.pushState({}, "", nextRoute);
      setTimeout(() => {
        throw new Error(text);
      }, 0);
    },
    { nextRoute: route, text: message },
  );

  const response = await responsePromise;
  expect(response.status()).toBe(204);
  const requestId = response.headers()["x-request-id"] ?? "";
  expect(requestId).toMatch(/^[A-Za-z0-9._-]{8,64}$/);

  // El 204 surt abans de la simbolització: la fila pot trigar un moment.
  await expect
    .poll(async () => (await listClientIssues(page)).some((issue) => issue.route === route))
    .toBe(true);
  const issue = (await listClientIssues(page)).find((candidate) => candidate.route === route);
  if (!issue) {
    throw new Error(`No s'ha desat cap error del navegador a ${route}`);
  }
  expect(issue.origin).toBe("client");
  expect(issue.code).toBe("CLIENT_ERROR");
  expect(issue.message).toBe(message);
  expect(issue.top_frame).toBeTruthy();

  await expect
    .poll(async () =>
      (await clientEvents(page, issue.id)).some((event) => event.request_id === requestId),
    )
    .toBe(true);
  const event = (await clientEvents(page, issue.id)).find(
    (candidate) => candidate.request_id === requestId,
  );
  expect(event?.stack).toContain(message);

  await page.goto(`/?adf=${ADF_PRIMARY}&engine=${engine}`);
  await openPanelSection(page, "Ajustos");
  await page.getByRole("button", { name: /^Errors/ }).click();

  const item = issueItem(page, route);
  await expect(item).toBeVisible();
  await expect(item.getByText(/Navegador · CLIENT_ERROR/)).toBeVisible();

  await item.getByRole("button", { name: "Veure" }).click();
  await expect(item.getByText(requestId.slice(0, 8))).toBeVisible();
  await expect(item.getByText(message)).toBeVisible();
});

/**
 * Recorregut 10: un cas de Leaflet enviat pel navegador arriba al resum.
 *
 * És l'única prova que creua el camí sencer del comptador: `POST /api/map-engine`
 * → buffer en memòria → BD → `GET /api/monitoring/overview` → «Motors de mapa».
 * A l'entorn de test el tick de 60 s està aturat, així que el que fa possible la
 * prova és que l'overview aboca el buffer pendent abans de llegir; el tancament
 * de l'aplicació també l'aboca (`plugins/metrics.ts`).
 *
 * El total només pot créixer (altres proves i càrregues de pàgina també hi
 * sumen), per això es compara amb `>=`: tres avisos més, com a mínim.
 */
test("un cas de Leaflet enviat pel navegador arriba al resum", async ({ page, engine }) => {
  await page.goto(`/?adf=${ADF_PRIMARY}&engine=${engine}`);
  await expect(page.getByRole("button", { name: "Sistema", exact: true })).toBeVisible();

  const before = await leafletCases(page);

  // Des de l'origen de l'app, com el reporter del client: el guard d'origen ho
  // accepta i cap credencial no hi viatja.
  const statuses = await page.evaluate(async () => {
    const results: number[] = [];
    for (let i = 0; i < 3; i += 1) {
      const response = await fetch("/api/map-engine", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: "no-webgl2" }),
      });
      results.push(response.status);
    }
    return results;
  });
  expect(statuses).toEqual([204, 204, 204]);

  await expect.poll(async () => (await leafletCases(page)) >= before + 3).toBe(true);

  await openPanelSection(page, "Ajustos");
  await page.getByRole("button", { name: /^Resum/ }).click();

  const line = page.getByText(/casos de Leaflet al període/);
  await expect(line).toBeVisible();
  const shown = Number((await line.innerText()).match(/(\d+) casos de Leaflet/)?.[1] ?? "0");
  expect(shown).toBeGreaterThanOrEqual(before + 3);
  await expect(page.getByText(/sense WebGL2/)).toBeVisible();
});
