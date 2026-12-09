import { describe, expect, it } from "vitest";

import { manualsForRole } from "./manuals";

const BASE = "https://example.test/manuals/";

function files(role: string | null): string[] {
  return manualsForRole(role, BASE).map((manual) => manual.file);
}

describe("manualsForRole", () => {
  it("l'admin veu tots els manuals", () => {
    expect(files("admin")).toEqual(["admin.md", "coordinador.md", "voluntari.md", "public.md"]);
  });

  it("el coordinador veu el seu i els inferiors", () => {
    expect(files("coordinador")).toEqual(["coordinador.md", "voluntari.md", "public.md"]);
  });

  it("el voluntari veu el seu i el del públic", () => {
    expect(files("voluntari")).toEqual(["voluntari.md", "public.md"]);
  });

  it("el públic i els rols desconeguts només veuen el manual del públic", () => {
    expect(files("public")).toEqual(["public.md"]);
    expect(files(null)).toEqual(["public.md"]);
    expect(files("altres")).toEqual(["public.md"]);
  });

  it("resol l'URL base sense duplicar la barra final", () => {
    expect(manualsForRole("voluntari", BASE)[0]?.url).toBe(
      "https://example.test/manuals/voluntari.md",
    );
  });

  it("sense URL base no retorna cap manual", () => {
    expect(manualsForRole("admin", null)).toEqual([]);
    expect(manualsForRole("admin", "")).toEqual([]);
  });
});
