// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  buildClientErrorPayload,
  reportClientError,
  resetClientErrorReporting,
} from "./clientErrorReporter";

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

describe("agrupació dels enviaments", () => {
  const sendBeacon = vi.fn(() => true);

  /** Error amb una pila escrita a mà: el motor no la generaria així. */
  function errorWith(stack: string): Error {
    const error = new Error("boom");
    error.stack = stack;
    return error;
  }

  beforeEach(() => {
    resetClientErrorReporting();
    sendBeacon.mockClear();
    Object.defineProperty(navigator, "sendBeacon", { value: sendBeacon, configurable: true });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("a Firefox es fixa en el primer marc, no en el segon", () => {
    // Gecko no encapçala la pila: aquí la primera línia ja és el marc.
    reportClientError("error", errorWith("Mapa@https://h.test/assets/a.js:1:2"), "/mapa");
    reportClientError("error", errorWith("Llista@https://h.test/assets/a.js:9:9"), "/mapa");

    expect(sendBeacon).toHaveBeenCalledTimes(2);
  });

  it("el mateix primer marc no es repeteix encara que canviï el segon", () => {
    reportClientError(
      "error",
      errorWith("Mapa@https://h.test/assets/a.js:1:2\nA@https://h.test/assets/b.js:3:4"),
      "/mapa",
    );
    reportClientError(
      "error",
      errorWith("Mapa@https://h.test/assets/a.js:1:2\nB@https://h.test/assets/c.js:5:6"),
      "/mapa",
    );

    expect(sendBeacon).toHaveBeenCalledTimes(1);
  });

  it("amb un missatge que té `@` i `:port`, agrupa pel marc `at` i no per la capçalera", () => {
    // Amb un sol `find` la capçalera passava pel filtre de Gecko i el marc de V8
    // que ve després quedava fora de la clau d'agrupació.
    const header = "Error: contacta amb ops@example.com:443";
    reportClientError(
      "error",
      errorWith(`${header}\n    at Mapa (https://h.test/assets/a.js:1:2)`),
      "/mapa",
    );
    reportClientError(
      "error",
      errorWith(`${header}\n    at Llista (https://h.test/assets/b.js:5:6)`),
      "/mapa",
    );

    expect(sendBeacon).toHaveBeenCalledTimes(2);
  });

  it("a Chrome segueix valent el primer `at`, darrere la capçalera", () => {
    reportClientError(
      "error",
      errorWith("Error: boom\n    at Mapa (https://h.test/assets/a.js:1:2)\n    at A (url:3:4)"),
      "/mapa",
    );
    reportClientError(
      "error",
      errorWith("Error: boom\n    at Mapa (https://h.test/assets/a.js:1:2)\n    at B (url:5:6)"),
      "/mapa",
    );

    expect(sendBeacon).toHaveBeenCalledTimes(1);
  });
});
