import { ADF_NEIGHBOUR } from "./fixtures/accounts";
import { expect, test } from "./fixtures/test";

/**
 * Recorregut del push d'OSM com a job (V4-03, ADR 0020).
 *
 * El push no pot viure dins d'una sola petició: el panell rep un `202`, en
 * consulta l'estat i, si la pàgina es recarrega, reprèn el seguiment del job que
 * ja corre al servidor. Això és el que es prova aquí, amb l'OSM de proves
 * (`e2e/osmStub.ts`), que triga dos segons per node.
 *
 * Els hidrants es creen per l'API perquè el test comenci amb feina pendent; la
 * resta del recorregut és el que fa una persona: seleccionar, pujar, esperar.
 *
 * Va a l'ADF veïna (279) a posta: cap altre spec no la toca, així que el panell
 * només té les seues "Nous locals" encara que els tests corriuen en paral·lel.
 */
const CREATED = 4;

test("el panell ensenya el progrés, bloqueja les accions i reprèn el job en recarregar", async ({
  page,
  panel,
}) => {
  for (let i = 0; i < CREATED; i++) {
    const response = await page.request.post("/api/hidrants", {
      data: { adf_id: ADF_NEIGHBOUR, lat: 41.7, lon: 1.7 },
    });
    expect(response.status()).toBe(201);
  }

  await page.goto(`/?adf=${ADF_NEIGHBOUR}`);
  await expect(panel.getByText("Nous locals")).toBeVisible();

  await panel.getByText("Sel·leccionar tot").click();
  await panel.getByRole("button", { name: `Pujar (${CREATED})` }).click();

  // Progrés: el text i la barra surten mentre el job dura.
  await expect(panel.getByRole("status")).toHaveText(/Pujant a OSM/);
  const bar = panel.getByRole("progressbar", { name: "Progrés del push" });
  await expect(bar).toBeVisible();
  await expect(bar).toHaveAttribute("aria-valuemax", String(CREATED));

  // Un altre push respondria 409: les accions queden desactivades.
  await expect(panel.getByRole("button", { name: "Baixar d'OSM" })).toBeDisabled();
  await expect(panel.getByRole("button", { name: `Pujar (${CREATED})` })).toBeDisabled();
  await expect(panel.getByRole("button", { name: "Pujar a OSM" }).first()).toBeDisabled();

  // Recarregar no atura el job: el panell rellegeix el job actiu i el segueix.
  await page.reload();
  await expect(panel.getByRole("status")).toHaveText(/Pujant a OSM/);
  await expect(bar).toBeVisible();
  await expect(panel.getByRole("button", { name: "Baixar d'OSM" })).toBeDisabled();

  // En acabar, el progrés desapareix i les accions tornen.
  await expect(panel.getByRole("status")).toHaveCount(0, { timeout: 20_000 });
  await expect(panel.getByRole("button", { name: "Baixar d'OSM" })).toBeEnabled();
  await expect(panel.getByText("No hi ha canvis pendents")).toBeVisible();
});
