import { describe, expect, it } from "vitest";

import { engineErrorForReport } from "./engineError";

describe("engineErrorForReport", () => {
  it("posa el prefix al missatge i conserva la pila original", () => {
    const original = new TypeError("WebGL context lost");
    const wrapped = engineErrorForReport(original);

    expect(wrapped.message).toBe("Motor de mapa: WebGL context lost");
    expect(wrapped.name).toBe("TypeError");
    // La pila no s'inventa: és la de l'error que ha tombat el motor.
    expect(wrapped.stack).toBe(original.stack);
  });

  it("accepta un valor que no és un error", () => {
    expect(engineErrorForReport("boom").message).toBe("Motor de mapa: boom");
    expect(engineErrorForReport(undefined).message).toBe("Motor de mapa: error desconegut");
    expect(engineErrorForReport(new Error("")).message).toBe("Motor de mapa: error desconegut");
  });
});
