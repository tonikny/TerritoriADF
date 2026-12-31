import type { Page } from "@playwright/test";

export type PanelSection = "Usuaris" | "Federació" | "Ajustos" | "Ajuda";

/**
 * Obre una secció del panell: Federació és un àmbit de la pestanya «Activitat»;
 * Usuaris, Ajustos i Ajuda són seccions plegables de la pestanya «Sistema».
 */
export async function openPanelSection(page: Page, label: PanelSection): Promise<void> {
  if (label === "Federació") {
    await page.getByRole("button", { name: "Activitat", exact: true }).click();
    await page.getByRole("button", { name: /^Federació/ }).click();
    return;
  }
  await page.getByRole("button", { name: "Sistema", exact: true }).click();
  const header = page.getByRole("button", { name: new RegExp(`^${label}`) }).first();
  await header.waitFor({ state: "visible" });
  if ((await header.getAttribute("aria-expanded")) !== "true") {
    await header.click();
  }
}
