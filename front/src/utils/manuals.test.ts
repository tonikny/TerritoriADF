import { describe, expect, it } from "vitest";

import { manualForRole, parseManual } from "./manuals";

const SAMPLE = `# Manual d'ús

Text d'introducció.

---

## 1. Públic {#public}
Text públic.

---

## 2. Voluntari {#voluntari}
<!-- min: voluntari -->
Text voluntari.

---

## 3. Coordinador {#coordinador}
<!-- min: coordinador -->
Text coordinador.

---

## 4. Administrador {#admin}
<!-- min: admin -->
Text administrador.
`;

function ids(role: string | null): string[] {
  return parseManual(SAMPLE, role).sections.map((section) => section.id);
}

describe("manualForRole", () => {
  it("retorna un sol manual amb el rol de l'usuari", () => {
    expect(manualForRole("admin")).toMatchObject({ label: "Manual d'ús", role: "admin" });
    expect(manualForRole("coordinador").role).toBe("coordinador");
    expect(manualForRole("voluntari").role).toBe("voluntari");
  });

  it("tracta el públic i els rols desconeguts com a públic", () => {
    expect(manualForRole("public").role).toBe("public");
    expect(manualForRole(null).role).toBe("public");
    expect(manualForRole("altres").role).toBe("public");
  });

  it("carrega el manual únic inclòs al bundle", async () => {
    const manual = manualForRole("admin");

    await expect(manual.loadContent()).resolves.toContain("# Manual d'ús");
  });
});

describe("parseManual", () => {
  it("el públic només veu les seccions públiques", () => {
    expect(ids("public")).toEqual(["public"]);
    expect(ids(null)).toEqual(["public"]);
  });

  it("el voluntari veu les seccions públiques i les seves", () => {
    expect(ids("voluntari")).toEqual(["public", "voluntari"]);
  });

  it("el coordinador veu les seccions fins a coordinació", () => {
    expect(ids("coordinador")).toEqual(["public", "voluntari", "coordinador"]);
  });

  it("l'administrador veu totes les seccions", () => {
    expect(ids("admin")).toEqual(["public", "voluntari", "coordinador", "admin"]);
  });

  it("treu el marcador de rol, conserva el títol i neteja el separador", () => {
    const section = parseManual(SAMPLE, "admin").sections.find((item) => item.id === "voluntari");

    expect(section).toMatchObject({ title: "2. Voluntari", minRole: "voluntari" });
    expect(section!.body).toBe("Text voluntari.");
  });

  it("reconeix el marcador de rol encara que hi hagi una línia buida al davant", () => {
    const markdown = `## 1. Administració {#admin}\n\n<!-- min: admin -->\nText\n`;

    expect(parseManual(markdown, "public").sections).toHaveLength(0);
    expect(parseManual(markdown, "admin").sections[0]!.minRole).toBe("admin");
  });

  it("conserva un bloc de codi a la introducció sense tractar-ne els títols com a secció", () => {
    const markdown = `Text inicial\n\n\`\`\`\n## no és secció\n\`\`\`\n\n## 1. Públic {#public}\nText\n`;
    const parsed = parseManual(markdown, "public");

    expect(parsed.intro).toContain("```\n## no és secció\n```");
    expect(parsed.sections.map((section) => section.id)).toEqual(["public"]);
  });

  it("distingeix les seccions que comparteixen títol amb un sufix", () => {
    const markdown = `## Obrir el mapa\nU\n## Obrir el mapa\nDos\n## Obrir el mapa\nTres\n`;

    expect(parseManual(markdown, "public").sections.map((section) => section.id)).toEqual([
      "obrir-el-mapa",
      "obrir-el-mapa-2",
      "obrir-el-mapa-3",
    ]);
  });

  it("no tracta com a secció un títol dins d'un bloc de codi", () => {
    const markdown = `## 1. Públic {#public}\nText\n\n\`\`\`\n## no és secció\n\`\`\`\n\n## 2. Administració {#admin}\n<!-- min: admin -->\nText admin\n`;

    expect(parseManual(markdown, "public").sections.map((section) => section.id)).toEqual([
      "public",
    ]);
    expect(parseManual(markdown, "admin").sections.map((section) => section.id)).toEqual([
      "public",
      "admin",
    ]);
  });

  it("falla si el marcador de rol no és vàlid", () => {
    const markdown = `## 1. Secció {#seccio}\n<!-- min: coordiandor -->\nText\n`;

    expect(() => parseManual(markdown, "public")).toThrow(/Rol desconegut al manual/);
  });

  it("genera un ancoratge a partir del títol si no n'hi ha", () => {
    const markdown = `## 1. Obrir el mapa\nText\n`;

    expect(parseManual(markdown, "public").sections[0]!.id).toBe("1-obrir-el-mapa");
  });

  it("tots els enllaços interns del manual apunten a seccions visibles", async () => {
    const content = await manualForRole("admin").loadContent();
    const parsed = parseManual(content, "admin");
    const sectionIds = new Set(parsed.sections.map((section) => section.id));
    const links = [...content.matchAll(/\]\(#([a-z0-9-]+)\)/g)].map((match) => match[1]!);

    expect(links.length).toBeGreaterThan(0);
    for (const link of links) {
      expect(sectionIds.has(link)).toBe(true);
    }
  });

  it("el manual real té seccions de gestió amagades al públic i al voluntari", async () => {
    const content = await manualForRole("public").loadContent();
    const publicManual = parseManual(content, "public");
    const volunteerManual = parseManual(content, "voluntari");
    const coordinatorManual = parseManual(content, "coordinador");
    const adminManual = parseManual(content, "admin");

    expect(publicManual.sections).toHaveLength(11);
    expect(volunteerManual.sections).toHaveLength(24);
    expect(coordinatorManual.sections).toHaveLength(32);
    expect(adminManual.sections).toHaveLength(39);
    expect(publicManual.sections.every((section) => section.minRole === "public")).toBe(true);
    expect(volunteerManual.sections.every((section) => section.minRole !== "admin")).toBe(true);
    expect(adminManual.sections.some((section) => section.minRole === "admin")).toBe(true);
  });

  it("el text visible al públic i al voluntari no parla de rols", async () => {
    const content = await manualForRole("voluntari").loadContent();
    const parsed = parseManual(content, "voluntari");
    const visibleText = [parsed.intro, ...parsed.sections.map((section) => section.body)].join(
      "\n",
    );

    expect(visibleText).not.toMatch(
      /\b(rols?|coordinador|coordinadors|administrador|administradors|voluntari|voluntaris)\b/i,
    );
  });
});
