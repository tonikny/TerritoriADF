import fs from "node:fs";
import path from "node:path";

import { ACCOUNTS, ADF_NEIGHBOUR, ADF_PRIMARY } from "./fixtures/accounts";
import { openPanelSection } from "./fixtures/navigation";
import { expect, test } from "./fixtures/test";
import { E2E_DIR } from "./servers";

/**
 * Recorregut de comunicats i adjunts amb el backend de debò: alta amb imatge,
 * miniatura pública, substitució en editar, X per treure l'adjunt, estat
 * actualitzat en tornar a la llista sense recarregar la pàgina i enllaç directe
 * a un comunicat.
 */
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=",
  "base64",
);

const FEDERATION_NAME = "Federació E2E comunicats";

/** PDF mínim vàlid amb una pàgina i un requadre per comprovar que es pot pintar. */
function makePdf(): Buffer {
  const content = "0 0 1 rg 20 20 160 160 re f";
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] /Contents 4 0 R >>",
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
  ];
  let body = "%PDF-1.4\n";
  const offsets: number[] = [];
  objects.forEach((object, index) => {
    offsets.push(body.length);
    body += `${index + 1} 0 obj\n${object}\nendobj\n`;
  });
  const xrefOffset = body.length;
  body += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets) {
    body += `${String(offset).padStart(10, "0")} 00000 n \n`;
  }
  body += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return Buffer.from(body, "latin1");
}

test.describe("comunicats de federació i adjunts", () => {
  test("miniatura, edició, substitució i treure l'adjunt", async ({ page, engine, browser }) => {
    // La BD e2e és compartida: treu qualsevol federació prèvia d'aquesta ADF
    // perquè una execució interrompuda no deixe el test bloquejat.
    const existing = await page.request.get("/api/federations");
    expect(existing.status()).toBe(200);
    for (const federation of await existing.json()) {
      if (
        federation.nom === FEDERATION_NAME ||
        federation.adfs.some(
          (adf: { id: number }) => adf.id === ADF_PRIMARY || adf.id === ADF_NEIGHBOUR,
        )
      ) {
        await page.request.delete(`/api/federations/${federation.id}`);
      }
    }

    const created = await page.request.post("/api/federations", {
      data: { nom: FEDERATION_NAME, adf_ids: [ADF_PRIMARY, ADF_NEIGHBOUR] },
    });
    expect(created.status()).toBe(201);
    const federationId = (await created.json()).id as number;
    const attachmentFile = (announcementId: string): string =>
      path.join(E2E_DIR, "attachments", announcementId);
    const announcementIdByTitle = async (title: string): Promise<string> => {
      const response = await page.request.get(`/api/federations/${federationId}/announcements`);
      expect(response.status()).toBe(200);
      const items = (await response.json()) as Array<{ id: string; titol: string }>;
      const found = items.find((item) => item.titol === title);
      if (!found) {
        throw new Error(`No s'ha trobat el comunicat «${title}»`);
      }
      return found.id;
    };
    let cartellId = "";
    let pdfId = "";

    try {
      await page.goto(`/?adf=${ADF_PRIMARY}&engine=${engine}`);
      await openPanelSection(page, "Comunicats federació");

      const panel = page.locator("aside");
      await expect(panel.getByRole("heading", { name: "Comunicats", exact: true })).toBeVisible();
      await panel.getByRole("button", { name: "Nou comunicat" }).click();

      const form = panel.locator("form");
      await form.getByLabel("Títol").fill("Cartell de la trobada");
      await form.getByLabel("Text").fill("Adjuntem el cartell de la trobada comarcal.");
      await form.getByRole("checkbox").first().check();
      await form
        .getByLabel("Adjunt (PDF o imatge, màxim 2 MB)", { exact: true })
        .setInputFiles({ name: "cartell.png", mimeType: "image/png", buffer: PNG });

      await expect(form.getByRole("img", { name: "cartell.png" })).toBeVisible();
      await expect(form.getByText("cartell.png", { exact: true })).toBeVisible();
      await expect(form.getByRole("button", { name: "Canviar el fitxer" })).toBeVisible();
      await expect(form.getByRole("button", { name: "Treu l'adjunt" })).toHaveCount(0);

      await form.getByRole("button", { name: "Publica el comunicat" }).click();

      const article = panel.locator("article").filter({ hasText: "Cartell de la trobada" });
      await expect(article).toBeVisible();
      const attachmentButton = article.getByRole("button", {
        name: "Obre l'adjunt cartell.png",
      });
      await expect(attachmentButton).toBeVisible();
      const image = article.getByRole("img", { name: "cartell.png" });
      await expect(image).toBeVisible();
      await expect
        .poll(() => image.evaluate((element: HTMLImageElement) => element.naturalWidth))
        .toBeGreaterThan(0);
      await expect(article.getByText("cartell.png", { exact: true })).toHaveCount(0);
      await expect(article.getByRole("button", { name: "Treu l'adjunt" })).toHaveCount(0);
      const firstUrl = await image.getAttribute("src");
      expect(firstUrl).toContain(`/api/federations/${federationId}/announcements/`);
      expect(firstUrl).toContain("?v=");
      cartellId = await announcementIdByTitle("Cartell de la trobada");
      expect(fs.existsSync(attachmentFile(cartellId))).toBe(true);

      // Edició: nom sota la miniatura i X per treure l'adjunt existent.
      await article
        .getByRole("button", { name: "Editar el comunicat Cartell de la trobada" })
        .click();
      await expect(form.getByRole("img", { name: "cartell.png" })).toBeVisible();
      await expect(form.getByText("cartell.png", { exact: true })).toBeVisible();
      await expect(form.getByRole("button", { name: "Treu l'adjunt" })).toBeVisible();

      // Substitueix la imatge i torna a la publicació sense recarregar.
      await form
        .getByLabel("Adjunt (PDF o imatge, màxim 2 MB)", { exact: true })
        .setInputFiles({ name: "cartell-nou.png", mimeType: "image/png", buffer: PNG });
      await expect(form.getByRole("img", { name: "cartell-nou.png" })).toBeVisible();
      await expect(form.getByText("cartell-nou.png", { exact: true })).toBeVisible();
      await form.getByRole("button", { name: "Desa els canvis" }).click();

      const updatedButton = article.getByRole("button", {
        name: "Obre l'adjunt cartell-nou.png",
      });
      await expect(updatedButton).toBeVisible();
      const updatedImage = article.getByRole("img", { name: "cartell-nou.png" });
      await expect(updatedImage).toBeVisible();
      await expect
        .poll(() => updatedImage.evaluate((element: HTMLImageElement) => element.naturalWidth))
        .toBeGreaterThan(0);
      const secondUrl = await updatedImage.getAttribute("src");
      expect(secondUrl).not.toBe(firstUrl);
      expect(fs.existsSync(attachmentFile(cartellId))).toBe(true);

      // Edició: la X treu l'adjunt del servidor i la publicació queda sense miniatura.
      await article
        .getByRole("button", { name: "Editar el comunicat Cartell de la trobada" })
        .click();
      await expect(form.getByRole("img", { name: "cartell-nou.png" })).toBeVisible();
      await expect(form.getByText("cartell-nou.png", { exact: true })).toBeVisible();
      page.once("dialog", (dialog) => void dialog.accept());
      await form.getByRole("button", { name: "Treu l'adjunt" }).click();

      await expect(form.getByRole("img", { name: "cartell-nou.png" })).toHaveCount(0);
      await expect(form.getByRole("button", { name: "Canviar el fitxer" })).toHaveCount(0);
      await expect(form.getByRole("button", { name: "Tria un fitxer" })).toBeVisible();

      await form.getByRole("button", { name: "Desa els canvis" }).click();
      await expect(article.getByRole("button", { name: /^Obre l'adjunt/ })).toHaveCount(0);
      await expect(article.getByRole("img")).toHaveCount(0);
      expect(fs.existsSync(attachmentFile(cartellId))).toBe(false);

      // També admet un PDF: el formulari en preveu la miniatura i, en publicar,
      // la publicació en mostra el botó amb la vista incrustada.
      await panel.getByRole("button", { name: "Nou comunicat" }).click();
      await form.getByLabel("Títol").fill("Circular en PDF");
      await form.getByLabel("Text").fill("Adjuntem la circular en PDF.");
      await form.getByRole("checkbox").first().check();
      await form
        .getByLabel("Adjunt (PDF o imatge, màxim 2 MB)", { exact: true })
        .setInputFiles({ name: "circular.pdf", mimeType: "application/pdf", buffer: makePdf() });
      await expect(form.getByText("circular.pdf", { exact: true })).toBeVisible();
      await form.getByRole("button", { name: "Publica el comunicat" }).click();

      const pdfArticle = panel.locator("article").filter({ hasText: "Circular en PDF" });
      await expect(pdfArticle).toBeVisible();
      await expect(
        pdfArticle.getByRole("button", { name: "Obre l'adjunt circular.pdf" }),
      ).toBeVisible();
      pdfId = await announcementIdByTitle("Circular en PDF");
      expect(fs.existsSync(attachmentFile(pdfId))).toBe(true);
      const pdfThumbnail = pdfArticle.getByRole("img", { name: "circular.pdf" });
      await expect(pdfThumbnail).toBeVisible();
      // El requadre del PDF és blau: comprova que la pàgina s'ha pintat al canvas.
      await expect
        .poll(() =>
          pdfThumbnail.evaluate(
            (element: HTMLCanvasElement) =>
              element.getContext("2d")?.getImageData(element.width / 2, element.height / 2, 1, 1)
                .data[2] ?? 0,
          ),
        )
        .toBeGreaterThan(200);

      // L'enllaç de Telegram obre Activitat > Comunicats federació i destaca el comunicat.
      const list = await page.request.get(`/api/federations/${federationId}/announcements`);
      const announcements = (await list.json()) as Array<{ id: string; titol: string }>;
      const linked = announcements.find((item) => item.titol === "Circular en PDF") as {
        id: string;
      };
      await page.goto(`/?adf=${ADF_PRIMARY}&comunicat=${linked.id}&engine=${engine}`);
      const announcementArticles = page.locator("article[id^='comunicat-']");
      const linkedArticle = announcementArticles.filter({ hasText: "Circular en PDF" });
      await expect(linkedArticle).toBeVisible();
      await expect(linkedArticle).toHaveClass(/ring-primary/);

      // La cerca retalla la llista i es pot netejar.
      await page.getByLabel("Cerca comunicats").fill("Circular");
      await expect(announcementArticles).toHaveCount(1);
      await expect(linkedArticle).toBeVisible();
      await page.getByLabel("Cerca comunicats").fill("");
      await expect(announcementArticles).toHaveCount(2);

      // Destinataris plegats: llista les ADFs destinatàries amb el ràtio d'usuaris que l'han llegit.
      const recipients = article.locator("details");
      const summary = recipients.locator("summary");
      await expect(summary).toContainText("Destinataris (llegit per 0/2)");
      expect(await recipients.evaluate((element: HTMLDetailsElement) => element.open)).toBe(false);
      await summary.click();
      await expect(
        recipients
          .locator("li")
          .filter({ hasText: "ADF 278 de prova" })
          .getByText("0/2", { exact: true }),
      ).toBeVisible();
      await expect(
        recipients
          .locator("li")
          .filter({ hasText: "ADF 279 de prova veïna" })
          .getByText("0/1", { exact: true }),
      ).toBeVisible();

      // Un usuari de cada ADF el marca com a llegit: el ràtio de cada ADF i el títol s'actualitzen.
      const markReadAs = async (storageState: string): Promise<void> => {
        const context = await browser.newContext({ storageState });
        try {
          const response = await context.request.post(
            `/api/federations/${federationId}/announcements/${encodeURIComponent(cartellId)}/read`,
          );
          expect(response.status()).toBe(204);
        } finally {
          await context.close();
        }
      };
      await markReadAs(ACCOUNTS.coordinator.storageState);
      await markReadAs(ACCOUNTS.neighbour.storageState);

      await page.reload();
      await openPanelSection(page, "Comunicats federació");
      const reloadedPanel = page.locator("aside");
      const reloadedArticle = reloadedPanel
        .locator("article")
        .filter({ hasText: "Cartell de la trobada" });
      await expect(reloadedArticle.locator("summary")).toContainText(
        "Destinataris (llegit per 2/2)",
      );
      await reloadedArticle.locator("summary").click();
      await expect(
        reloadedArticle
          .locator("details li")
          .filter({ hasText: "ADF 278 de prova" })
          .getByText("1/2", { exact: true }),
      ).toBeVisible();
      await expect(
        reloadedArticle
          .locator("details li")
          .filter({ hasText: "ADF 279 de prova veïna" })
          .getByText("1/1", { exact: true }),
      ).toBeVisible();
    } finally {
      await page.request.delete(`/api/federations/${federationId}`);
      if (cartellId) {
        expect(fs.existsSync(attachmentFile(cartellId))).toBe(false);
      }
      if (pdfId) {
        expect(fs.existsSync(attachmentFile(pdfId))).toBe(false);
      }
    }
  });
});
