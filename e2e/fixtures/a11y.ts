import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";

/**
 * Regles WCAG 2.1 A i AA. Les de «bona pràctica» d'axe queden fora: no són un
 * defecte de la interfície.
 */
const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"];

/**
 * Passa `axe` per la pàgina i falla amb una llista llegible: regla, impacte i
 * selector. El comparteixen la suite d'escriptori i la del bottomsheet.
 */
export async function expectAccessible(page: Page, where: string): Promise<void> {
  const results = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
  const report = results.violations.map(
    (violation) =>
      `${violation.id} (${violation.impact ?? "?"}): ${violation.nodes
        .map((node) => node.target.join(" "))
        .join(", ")}`,
  );
  expect(report, `Violacions d'accessibilitat a ${where}`).toEqual([]);
}
