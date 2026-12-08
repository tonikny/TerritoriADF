import type { Page } from "@playwright/test";

import { ADF_PRIMARY } from "./fixtures/accounts";
import { expect, test } from "./fixtures/test";

interface ErrorPayload {
  code?: string;
  requestId?: string;
}

/**
 * Un reintent del CI o un servidor reutilitzat comparteixen la mateixa BD. Si
 * una passada anterior va deixar el 500 ignorat, el primer `boom` no el reobre
 * (és la semàntica de l'ADR 0026) i el recorregut començaria sense el seu element.
 * El normalitzem per API perquè cada passada arrenqui en estat obert.
 */
async function reopenBoomIssue(page: Page): Promise<number> {
  const response = await page.request.get("/api/monitoring/issues?limit=50");
  expect(response.ok()).toBe(true);
  const body = (await response.json()) as {
    issues: Array<{ id: number; route: string; status: string }>;
  };
  const issue = body.issues.find((candidate) => candidate.route === "/api/e2e/boom");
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
test("un 500 provocat arriba al panell i es pot resoldre i ignorar", async ({ page, engine }) => {
  const boom = await page.request.get("/api/e2e/boom");
  expect(boom.status()).toBe(500);
  const payload = (await boom.json()) as ErrorPayload;
  expect(payload.code).toBe("INTERNAL_ERROR");
  expect(payload.requestId).toMatch(/^[A-Za-z0-9._-]{8,64}$/);
  const issueId = await reopenBoomIssue(page);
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
  await page.getByRole("button", { name: "Ajustos" }).click();
  await page.getByRole("button", { name: /^Errors/ }).click();

  const item = page.getByRole("listitem").filter({ hasText: "/api/e2e/boom" }).first();
  await expect(item).toBeVisible();
  await expect(item.getByText(/INTERNAL_ERROR/)).toBeVisible();

  // «Veure» desplega les ocurrències amb el requestId per creuar-les amb el log.
  await item.getByRole("button", { name: "Veure" }).click();
  await expect(item.getByText(storedRef.slice(0, 8))).toBeVisible();

  // Resoldre'l el trau del filtre «Oberts».
  await item.getByRole("button", { name: "Resoldre" }).click();
  await expect(item).toHaveCount(0);

  // Un error resolt que torna a passar es reobre sol (ADR 0026).
  expect((await page.request.get("/api/e2e/boom")).status()).toBe(500);
  await page.reload();
  await page.getByRole("button", { name: /^Errors/ }).click();
  const reopened = page.getByRole("listitem").filter({ hasText: "/api/e2e/boom" }).first();
  await expect(reopened).toBeVisible();
  await expect(reopened.getByRole("button", { name: "Resoldre" })).toBeVisible();

  // Ignorar sí que és permanent: no torna a sonar i el botó canvia a «Reobrir».
  await reopened.getByRole("button", { name: "Ignorar" }).click();
  await expect(reopened).toHaveCount(0);
  await page.getByLabel("Filtra els errors per estat").selectOption("all");
  const ignored = page.getByRole("listitem").filter({ hasText: "/api/e2e/boom" }).first();
  await expect(ignored.getByRole("button", { name: "Reobrir" })).toBeVisible();
  await expect(ignored.getByRole("button", { name: "Ignorar" })).toHaveCount(0);
});
