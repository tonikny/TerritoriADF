import type { Page } from "@playwright/test";

export type PanelSection = "Usuaris" | "Comunicats federació" | "Ajustos" | "Ajuda";

/**
 * Obre una secció plegable del panell: Comunicats federació és a la pestanya
 * «Activitat»; Usuaris, Ajustos i Ajuda són a la pestanya «Sistema».
 */
export async function openPanelSection(page: Page, label: PanelSection): Promise<void> {
  if (label === "Comunicats federació") {
    await page.getByRole("button", { name: "Activitat", exact: true }).click();
  } else {
    await page.getByRole("button", { name: "Sistema", exact: true }).click();
  }
  const header = page.getByRole("button", { name: new RegExp(`^${label}`) }).first();
  await header.waitFor({ state: "visible" });
  if ((await header.getAttribute("aria-expanded")) !== "true") {
    await header.click();
  }
}
