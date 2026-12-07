/**
 * `POST /api/client-errors`: l'entrada dels errors del navegador.
 *
 * Prova el camí complet (guard d'origen, validació, fre per IP i 204), les
 * peces pures que en sanejen el contingut i que l'error acabi a
 * `monitoring_issues` amb origen `client`.
 */
import type { FastifyInstance } from "fastify";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { db } from "../src/db/index.js";
import { MonitoringRepository } from "../src/db/repositories/monitoringRepository.js";
import { monitoringEvents, monitoringIssues } from "../src/db/schema.js";
import {
  createErrorBudget,
  sanitizeClientRoute,
  sanitizeClientStack,
  sanitizeClientText,
} from "../src/services/clientErrors.js";
import { clientErrorQueueBusy, drainClientErrorQueue } from "../src/services/clientErrorQueue.js";
import { createTestApp } from "./helpers/app.js";

let app: FastifyInstance;

beforeAll(async () => {
  app = await createTestApp();
});

afterAll(async () => {
  await app.close();
});

beforeEach(async () => {
  // La captura va en cua: si un test anterior n'ha deixat una a mitges, escriuria
  // després d'esborrar les taules i contaminaria el següent.
  await drainClientErrorQueue();
  db.delete(monitoringEvents).run();
  db.delete(monitoringIssues).run();
});

const valid = {
  kind: "error" as const,
  message: "Cannot read properties of undefined (reading 'layer')",
  stack: "TypeError: Cannot read properties of undefined\n    at MapPanel (index-abc123.js:1:2345)",
  route: "/mapa",
  app_version: "abc1234",
};

function report(body: unknown, options: { remoteAddress?: string; origin?: string | null } = {}) {
  return app.inject({
    method: "POST",
    url: "/api/client-errors",
    payload: body as Record<string, unknown>,
    remoteAddress: options.remoteAddress ?? "127.0.0.1",
    headers: {
      host: "localhost",
      ...(options.origin === null ? {} : { origin: options.origin ?? "http://localhost" }),
    },
  });
}

describe("POST /api/client-errors", () => {
  it("accepta l'error i respon 204 sense cos", async () => {
    const response = await report(valid);

    expect(response.statusCode).toBe(204);
    expect(response.body).toBe("");
  });

  it("respon 204 sense esperar la traducció de la pila", async () => {
    let releaseFetch!: (value: Response) => void;
    // Un mapa que no arriba: la feina queda aturada dins la cua, com amb un host
    // lent. La petició, en canvi, ha de tornar igualment.
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation(
      () =>
        new Promise<Response>((resolve) => {
          releaseFetch = resolve;
        }),
    );

    try {
      const response = await report({
        ...valid,
        stack: "TypeError: x\n    at f (http://localhost/assets/index-abc.js:1:2)",
      });

      expect(response.statusCode).toBe(204);
      // El que és lent encara no ha acabat i la fila no s'ha escrit: el handler
      // no queda retingut esperant mapes.
      expect(clientErrorQueueBusy()).toBe(true);
      expect(MonitoringRepository.listIssues()).toHaveLength(0);

      releaseFetch(new Response("", { status: 404 }));
      await drainClientErrorQueue();

      expect(MonitoringRepository.listIssues()).toHaveLength(1);
    } finally {
      fetchSpy.mockRestore();
    }
  });

  it("el desa a monitoring_issues amb origen client i el requestId", async () => {
    const response = await report(valid);
    await drainClientErrorQueue();

    const [issue] = MonitoringRepository.listIssues();
    expect(issue).toMatchObject({
      origin: "client",
      code: "CLIENT_ERROR",
      method: "PAGE",
      route: "/mapa",
      count: 1,
    });

    const events = MonitoringRepository.listIssueEvents(issue!.id);
    expect(events).toHaveLength(1);
    expect(events[0]?.request_id).toBe(String(response.headers["x-request-id"]));
    expect(events[0]?.stack).toContain("MapPanel");
    expect(events[0]?.status_code).toBe(0);
  });

  it("accepta un error sense pila ni versió", async () => {
    const response = await report({ kind: "unhandledrejection", message: "Failed to fetch" });

    expect(response.statusCode).toBe(204);
  });

  it("rebutja un kind que no existeix", async () => {
    const response = await report({ ...valid, kind: "render" });

    expect(response.statusCode).toBe(400);
    expect(response.json()).toMatchObject({ code: "VALIDATION_ERROR" });
  });

  it("rebutja un missatge més llarg del límit", async () => {
    const response = await report({ kind: "error", message: "x".repeat(301) });

    expect(response.statusCode).toBe(400);
  });

  it("rebutja una pila més llarga del camp abans del log", async () => {
    const response = await report({ kind: "error", message: "x", stack: "y".repeat(1_300) });

    expect(response.statusCode).toBe(400);
  });

  it("talla amb 413 un cos més gran del límit", async () => {
    const response = await report({ kind: "error", message: "x", stack: "y".repeat(5_000) });

    expect(response.statusCode).toBe(413);
  });

  it("rebutja una mutació d'un altre origen", async () => {
    const response = await report(valid, { origin: "https://altre.example" });

    expect(response.statusCode).toBe(403);
    expect(response.json()).toMatchObject({ code: "ORIGIN_NOT_ALLOWED" });
  });

  it("talla la ràfega d'una mateixa IP amb 429 i Retry-After", async () => {
    const remoteAddress = "198.51.100.7";

    for (let i = 0; i < 20; i += 1) {
      const response = await report(valid, { remoteAddress });
      expect(response.statusCode).toBe(204);
    }

    const limited = await report(valid, { remoteAddress });
    expect(limited.statusCode).toBe(429);
    expect(limited.headers["retry-after"]).toBe("60");
    expect(limited.json()).toMatchObject({ code: "RATE_LIMITED" });
  });
});

describe("sanejament del que s'imprimeix", () => {
  it("treu la query i el fragment de la ruta", () => {
    expect(sanitizeClientRoute("/mapa?adf=278#hidrant-12")).toBe("/mapa");
    expect(sanitizeClientRoute("/ajustos/usuarios")).toBe("/ajustos/usuarios");
  });

  it("descarta el que no és un camí", () => {
    expect(sanitizeClientRoute("javascript:alert(1)")).toBeNull();
    expect(sanitizeClientRoute("https://altre.example/mapa")).toBeNull();
    expect(sanitizeClientRoute(undefined)).toBeNull();
  });

  it("conserva els salts de línia de la pila i en treu els controls", () => {
    const stack = "TypeError: x\r\n    at f (a.js:1:2)\u0000\u0007";
    const clean = sanitizeClientStack(stack, 1_200);

    expect(clean).toBe("TypeError: x\n    at f (a.js:1:2)");
    expect(sanitizeClientStack("z".repeat(50), 10)).toHaveLength(10);
  });

  it("col·lapsa els espais i retalla el text", () => {
    expect(sanitizeClientText("  Error\n\n  amb   salts\tde línia  ", 300)).toBe(
      "Error amb salts de línia",
    );
    expect(sanitizeClientText("x".repeat(50), 10)).toHaveLength(10);
  });
});

describe("fre per clau", () => {
  it("deixa passar el límit i torna a obrir quan passa la finestra", () => {
    let now = 1_000;
    const budget = createErrorBudget({ limit: 2, windowMs: 60_000, clock: () => now });

    expect(budget.allow("1.2.3.4")).toBe(true);
    expect(budget.allow("1.2.3.4")).toBe(true);
    expect(budget.allow("1.2.3.4")).toBe(false);
    expect(budget.allow("5.6.7.8")).toBe(true);

    now += 60_001;
    expect(budget.allow("1.2.3.4")).toBe(true);
  });
});
