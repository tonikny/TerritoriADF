// @vitest-environment node
//
// Regles de les contrasenyes noves: els missatges surten en l'ordre dels camps
// i cada error atura els següents.
import { describe, expect, it } from "vitest";

import { passwordErrors } from "./passwordRules";

describe("passwordErrors", () => {
  it("demana la contrasenya actual i la nova quan falten", () => {
    const errors = passwordErrors({ current: "", next: "", repeat: "" }, 8);

    expect(Object.keys(errors)).toEqual(["current-password", "new-password"]);
    expect(errors["current-password"]).toBe("Escriu la contrasenya actual.");
    expect(errors["new-password"]).toBe("Escriu la contrasenya nova.");
  });

  it("no demana la contrasenya actual si el formulari no en té", () => {
    const draft = { current: "", next: "contrasenya", repeat: "contrasenya" };

    expect(passwordErrors(draft, 8, { requireCurrent: false })).toEqual({});
  });

  it("exigeix la longitud mínima", () => {
    const errors = passwordErrors({ current: "vella", next: "curta", repeat: "curta" }, 8);

    expect(errors).toEqual({
      "new-password": "La contrasenya ha de tenir almenys 8 caràcters.",
    });
  });

  it("demana repetir la contrasenya nova", () => {
    const errors = passwordErrors({ current: "vella", next: "contrasenya", repeat: "" }, 8);

    expect(errors).toEqual({ "repeat-password": "Repeteix la contrasenya." });
  });

  it("rebutja la repetició si no coincideix", () => {
    const errors = passwordErrors({ current: "vella", next: "contrasenya", repeat: "altra" }, 8);

    expect(errors).toEqual({
      "repeat-password": "Les contrasenyes noves no coincideixen.",
    });
  });

  it("accepta el formulari quan tot és correcte", () => {
    const draft = { current: "vella", next: "contrasenya", repeat: "contrasenya" };

    expect(passwordErrors(draft, 8)).toEqual({});
  });
});
