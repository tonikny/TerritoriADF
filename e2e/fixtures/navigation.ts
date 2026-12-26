import type { Page } from "@playwright/test";

export type MesSubtab = "Usuaris" | "Federació" | "Ajustos" | "Ajuda";

/**
 * Obre un subpanell de la pestanya «Més» (Usuaris, Federació, Ajustos o Ajuda). Si ja hi
 * ha un subpanell obert, primer torna a la llista amb el botó «Torna a Més».
 */
export async function openMesSubtab(page: Page, label: MesSubtab): Promise<void> {
  await page.getByRole("button", { name: "Més", exact: true }).click();
  const back = page.getByRole("button", { name: "Torna a Més" });
  const target = page.getByRole("button", { name: new RegExp(`^${label}`) });
  // El subpanell desat es carrega sota demanda: espera que haja aparegut o la
  // llista de subpanells o el botó de tornada, en lloc de mirar-ho tot seguit.
  await back.or(target).first().waitFor({ state: "visible" });
  if (await back.isVisible()) {
    await back.click();
  }
  await target.click();
}
