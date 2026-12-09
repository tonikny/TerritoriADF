//
// El prefix de l'error del motor ha de cabre a la validació de
// `/api/client-errors` (300 caràcters de missatge i 1.200 de pila): si el
// prefix fes créixer el cos, el backend el rebutjaria i es perdria la causa.
import { describe, expect, it } from "vitest";

import { engineErrorForReport } from "@/map/core/engineError";
import { buildClientErrorPayload } from "@/shared/errors/clientErrorReporter";

describe("engineErrorForReport dins del reporter", () => {
  it("el cos que en surt passa la validació del reporter", () => {
    const payload = buildClientErrorPayload(
      "boundary",
      engineErrorForReport(new RangeError("x".repeat(400))),
      "/mapa",
    );

    expect(payload).not.toBeNull();
    expect(payload?.message).toHaveLength(300);
    expect(payload?.route).toBe("/mapa");
    expect(payload?.stack?.length).toBeLessThanOrEqual(1_200);
  });
});
