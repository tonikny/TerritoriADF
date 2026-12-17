import type { Page } from "@playwright/test";

export type MesSubtab = "Usuaris" | "Ajustos" | "Ajuda";

/**
 * Obre un subpanell de la pestanya «Més» (Usuaris, Ajustos o Ajuda). Si ja hi
 * ha un subpanell obert, primer torna a la llista amb el botó «Torna a Més».
 */
export async function openMesSubtab(page: Page, label: MesSubtab): Promise<void> {
  await page.getByRole("button", { name: "Més", exact: true }).click();
  const back = page.getByRole("button", { name: "Torna a Més" });
  if (await back.isVisible()) {
    await back.click();
  }
  await page.getByRole("button", { name: new RegExp(`^${label}`) }).click();
}
