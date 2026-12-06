import { describe, expect, it } from "vitest";

import { buildClientErrorPayload } from "./clientErrorReporter";

describe("buildClientErrorPayload", () => {
  it("construeix el cos amb el missatge, la pila i la ruta", () => {
    const payload = buildClientErrorPayload("error", new TypeError("x is not a function"), "/mapa");

    expect(payload).toMatchObject({
      kind: "error",
      message: "x is not a function",
      route: "/mapa",
    });
    expect(payload?.stack).toContain("TypeError");
  });

  it("accepta un text solt com a error", () => {
    expect(buildClientErrorPayload("unhandledrejection", "Failed to fetch", "/")).toMatchObject({
      kind: "unhandledrejection",
      message: "Failed to fetch",
    });
  });

  it("no envia res si el missatge queda buit", () => {
    expect(buildClientErrorPayload("error", new Error("   \n  "), "/mapa")).toBeNull();
  });

  it("retalla el missatge a 300 caràcters", () => {
    const payload = buildClientErrorPayload("boundary", new Error("y".repeat(500)), "/mapa");

    expect(payload?.message).toHaveLength(300);
  });

  it("retalla la pila a la mateixa mida que accepta el backend", () => {
    const error = new Error("x");
    error.stack = `${error.stack ?? ""}\n${"at".repeat(2_000)}`;

    const payload = buildClientErrorPayload("error", error, "/mapa");

    expect(payload?.stack).toHaveLength(1_200);
  });
});
