import { describe, expect, it } from "vitest";

import { manualsForRole } from "./manuals";

function keys(role: string | null): string[] {
  return manualsForRole(role).map((manual) => manual.key);
}

describe("manualsForRole", () => {
  it("l'admin veu tots els manuals", () => {
    expect(keys("admin")).toEqual(["admin", "coordinador", "voluntari", "public"]);
  });

  it("el coordinador veu el seu i els inferiors", () => {
    expect(keys("coordinador")).toEqual(["coordinador", "voluntari", "public"]);
  });

  it("el voluntari veu el seu i el del públic", () => {
    expect(keys("voluntari")).toEqual(["voluntari", "public"]);
  });

  it("el públic i els rols desconeguts només veuen el manual del públic", () => {
    expect(keys("public")).toEqual(["public"]);
    expect(keys(null)).toEqual(["public"]);
    expect(keys("altres")).toEqual(["public"]);
  });

  it("carrega el contingut del manual inclòs al bundle", async () => {
    const [admin] = manualsForRole("admin");

    await expect(admin!.loadContent()).resolves.toContain("# Manual de l'administrador");
  });
});
