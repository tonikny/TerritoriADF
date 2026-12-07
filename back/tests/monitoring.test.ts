/**
 * Captura dels errors ≥ 500 (pas 2 del monitoratge).
 *
 * Es prova amb un 500 provocat de debò: `buildApp()` amb tota la canonada real
 * (error handler, repositori i BD del fitxer) i dues rutes que només existeixen
 * al test, una que llança un error genèric i una que llança un
 * `InternalServerError` del domini. El `Notifier` i el `Clock` són falsos
 * (`{ services }`), així que cap test surt a la xarxa ni espera el rellotge.
 */
import type { MonitoringIssue } from "@territoriadf/contracts/monitoring";
import type { FastifyInstance } from "fastify";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { buildApp } from "../src/app.js";
import { db } from "../src/db/index.js";
import { MonitoringRepository } from "../src/db/repositories/monitoringRepository.js";
import {
  accessEvents,
  monitoringEvents,
  monitoringIssues,
  monitoringMeta,
  requestStats,
  userActivityDaily,
} from "../src/db/schema.js";
import { InternalServerError } from "../src/errors.js";
import type { Notifier } from "../src/ports.js";
import {
  alertText,
  durationText,
  fingerprintOf,
  panelUrl,
  recordError,
  topFrameOf,
} from "../src/services/monitoring.js";
import type { ErrorBody } from "./helpers/types.js";

const AT = "2026-12-04T10:00:00.000Z";

let app: FastifyInstance;
let now = AT;

/** Textos que la captura hauria enviat per Telegram. */
const sent: string[] = [];

const notifier: Notifier = {
  notifyAdmins(text) {
    sent.push(text);
    return Promise.resolve();
  },
  notifyAdf() {
    return Promise.resolve();
  },
};

const clock = { nowIso: () => now };

function clearMonitoring(): void {
  db.delete(monitoringEvents).run();
  db.delete(monitoringIssues).run();
  db.delete(accessEvents).run();
  db.delete(requestStats).run();
  db.delete(userActivityDaily).run();
  db.delete(monitoringMeta).run();
}

/** Error amb una pila fixada: la línia i la columna són la variable. */
function errorAt(location: string): Error {
  const error = new Error("fallada de prova");
  error.stack = `Error: fallada de prova\n    at listarHidrants (/app/dist/routes/hidrants.js:${location})`;
  return error;
}

/** Rutes només de test: no són a l'aplicació i només viuen ací. */
function registerProbeRoutes(target: FastifyInstance): void {
  target.get("/api/prova-generic/:id", async () => {
    throw new Error("fallada de prova");
  });
  target.get("/api/prova-domini/:id", async () => {
    throw new InternalServerError("fallada de domini");
  });
  target.get("/api/prova-secret/:secret", async () => {
    throw new Error("fallada de prova amb secret al camí");
  });
}

beforeAll(async () => {
  clearMonitoring();
  app = await buildApp({ services: { notifier, clock } });
  registerProbeRoutes(app);
});

afterAll(async () => {
  await app.close();
});

beforeEach(() => {
  clearMonitoring();
  sent.length = 0;
  now = AT;
});

describe("captura dels errors ≥ 500", () => {
  it("apunta un 500 genèric amb el requestId de la resposta", async () => {
    const response = await app.inject({
      method: "GET",
      url: "/api/prova-generic/abc",
      headers: { "x-request-id": "prova-500-8f3c1a2b" },
    });

    expect(response.statusCode).toBe(500);
    const body = response.json<ErrorBody>();
    expect(body.code).toBe("INTERNAL_ERROR");
    expect(body.requestId).toBe("prova-500-8f3c1a2b");

    const issue = MonitoringRepository.listIssues()[0];
    expect(issue?.route).toBe("/api/prova-generic/:id");
    expect(issue?.count).toBe(1);
    expect(issue?.status).toBe("open");

    const events = MonitoringRepository.listIssueEvents(issue?.id ?? 0);
    expect(events).toHaveLength(1);
    expect(events[0]?.request_id).toBe("prova-500-8f3c1a2b");
    expect(events[0]?.status_code).toBe(500);
    expect(events[0]?.stack).toContain("at ");
  });

  it("apunta l'InternalServerError del domini, que abans no es logava", async () => {
    const response = await app.inject({ method: "GET", url: "/api/prova-domini/1" });

    expect(response.statusCode).toBe(500);
    expect(response.json<ErrorBody>().code).toBe("INTERNAL_ERROR");

    const issue = MonitoringRepository.listIssues()[0];
    expect(issue?.code).toBe("INTERNAL_ERROR");
    expect(issue?.route).toBe("/api/prova-domini/:id");
    expect(sent).toHaveLength(1);
  });

  it("agrupa el mateix error amb un id variable al text", async () => {
    await app.inject({ method: "GET", url: "/api/prova-generic/abc" });
    const response = await app.inject({ method: "GET", url: "/api/prova-generic/def" });

    expect(response.statusCode).toBe(500);
    const issues = MonitoringRepository.listIssues();
    expect(issues).toHaveLength(1);
    expect(issues[0]?.count).toBe(2);
    expect(issues[0]?.fingerprint).toContain("/api/prova-generic/:id");
    // Un event complet per fingerprint cada 5 min: el segon només compta.
    expect(MonitoringRepository.listIssueEvents(issues[0]?.id ?? 0)).toHaveLength(1);
  });

  it("desa una ocurrència completa cada 5 min", async () => {
    await app.inject({ method: "GET", url: "/api/prova-generic/abc" });

    now = "2026-12-04T10:04:59.000Z";
    await app.inject({ method: "GET", url: "/api/prova-generic/abc" });

    now = "2026-12-04T10:05:00.000Z";
    await app.inject({ method: "GET", url: "/api/prova-generic/abc" });

    const issue = MonitoringRepository.listIssues()[0];
    expect(issue?.count).toBe(3);
    expect(MonitoringRepository.listIssueEvents(issue?.id ?? 0)).toHaveLength(2);
  });

  it("no apunta res d'una resposta 4xx", async () => {
    const response = await app.inject({ method: "GET", url: "/api/no-existeix" });

    expect(response.statusCode).toBe(404);
    expect(MonitoringRepository.listIssues()).toHaveLength(0);
    expect(sent).toHaveLength(0);
  });
});

describe("avís de Telegram", () => {
  it("avisa, calla dins del cooldown i torna a avisar d'una reaparició", async () => {
    await app.inject({
      method: "GET",
      url: "/api/prova-generic/abc",
      headers: { "x-request-id": "8f3c1a2b-prova" },
    });

    expect(sent).toHaveLength(1);
    expect(sent[0]).toContain("Error nou a l'API");
    expect(sent[0]).toContain("Ruta: GET /api/prova-generic/:id (INTERNAL_ERROR)");
    expect(sent[0]).toContain("Ref: 8f3c1a2b");
    expect(sent[0]).toContain("1 ocurrència");
    expect(sent[0]).toContain("/panel?tab=ajustos");
    expect((sent[0] ?? "").length).toBeLessThan(4096);

    // Dins del cooldown de 30 min no reavisa, encara que el fingerprint compti.
    now = "2026-12-04T10:06:00.000Z";
    await app.inject({ method: "GET", url: "/api/prova-generic/abc" });
    expect(sent).toHaveLength(1);

    // 35 min sense aparèixer: és una reaparició i el cooldown ja ha passat.
    now = "2026-12-04T10:41:00.000Z";
    await app.inject({ method: "GET", url: "/api/prova-generic/abc" });
    expect(sent).toHaveLength(2);
    expect(sent[1]).toContain("L'error torna a l'API");
    expect(sent[1]).toContain("3 ocurrències");
  });

  it("desa l'hora de l'avís a last_alert_at (sobreviu un reinici)", async () => {
    await app.inject({ method: "GET", url: "/api/prova-generic/abc" });

    expect(MonitoringRepository.listIssues()[0]?.last_alert_at).toBe(AT);
  });
});

describe("fingerprint estable entre desplegaments", () => {
  const base = {
    request: { requestId: "prova-1", method: "GET", route: "/api/hidrants", userId: null },
    code: "INTERNAL_ERROR" as const,
    statusCode: 500,
  };

  it("normalitza la línia i la columna del marc superior", () => {
    const frameAt = (location: string) =>
      `at listarHidrants (/app/dist/routes/hidrants.js:${location})`;

    expect(
      fingerprintOf({
        code: "INTERNAL_ERROR",
        method: "GET",
        route: "/api/hidrants",
        topFrame: frameAt("12:34"),
      }),
    ).toBe(
      fingerprintOf({
        code: "INTERNAL_ERROR",
        method: "GET",
        route: "/api/hidrants",
        topFrame: frameAt("87:5"),
      }),
    );
  });

  it("no obre un error nou quan el desplegament mou les línies", () => {
    recordError({ ...base, error: errorAt("12:34") }, { notifier, clock });
    recordError({ ...base, error: errorAt("87:5") }, { notifier, clock });

    const issues = MonitoringRepository.listIssues();
    expect(issues).toHaveLength(1);
    expect(issues[0]?.count).toBe(2);
    expect(issues[0]?.top_frame).toBe("at listarHidrants (/app/dist/routes/hidrants.js)");
  });
});

describe("el missatge que es desa (ADR 0019)", () => {
  beforeEach(clearMonitoring);

  it("no desa el missatge d'un INTERNAL_ERROR", () => {
    recordError(
      {
        request: { requestId: "prova-msg", method: "GET", route: "/api/hidrants", userId: null },
        code: "INTERNAL_ERROR",
        statusCode: 500,
        error: new Error("anna@example.org: no pot ser"),
      },
      { notifier, clock },
    );

    const [issue] = MonitoringRepository.listIssues();
    expect(issue?.message).toBeNull();
  });

  it("redacta el missatge de la resta de codis", () => {
    recordError(
      {
        request: { requestId: "prova-msg", method: "GET", route: "/api/hidrants", userId: null },
        code: "CONFLICT",
        statusCode: 409,
        error: new Error("Falla anna@example.org des de 203.0.113.45 amb token=abc123"),
      },
      { notifier, clock },
    );

    const [issue] = MonitoringRepository.listIssues();
    expect(issue?.message).toContain("[correu]");
    expect(issue?.message).toContain("[ip]");
    expect(issue?.message).toContain("token=[REDACTED]");
  });
});

describe("els avisos i l'estat ignorat (ADR 0026)", () => {
  it("un error ignorat no avisa encara que torni", async () => {
    await app.inject({ method: "GET", url: "/api/prova-domini/1" });
    expect(sent).toHaveLength(1);

    const issue = MonitoringRepository.listIssues()[0];
    MonitoringRepository.setIssueStatus(issue?.id ?? 0, "ignored", { at: now, resolvedBy: null });

    // Dos dies després, passada de sobres la finestra de reaparició.
    now = "2026-12-06T10:00:00.000Z";
    await app.inject({ method: "GET", url: "/api/prova-domini/1" });

    // No hi ha segon avís: el comptador és l'únic senyal.
    expect(sent).toHaveLength(1);
    expect(MonitoringRepository.listIssues()[0]?.count).toBe(2);
    expect(MonitoringRepository.listIssues()[0]?.status).toBe("ignored");
  });
});

describe("el text de l'avís (ADR 0026)", () => {
  const issue: MonitoringIssue = {
    id: 1,
    fingerprint: "INTERNAL_ERROR|GET|/api/hidrants",
    origin: "server",
    code: "INTERNAL_ERROR",
    method: "GET",
    route: "/api/hidrants",
    message: null,
    top_frame: null,
    count: 12,
    first_seen: "2026-11-03T10:00:00.000Z",
    last_seen: "2026-12-04T10:00:00.000Z",
    status: "open",
    resolved_at: null,
    resolved_by: null,
    last_alert_at: null,
    reopened_at: "2026-12-03T22:14:00.000Z",
    reopen_count: 1,
    dismissed_count: 0,
  };

  it("un error que torna diu des de quan ha tornat i quan va començar", () => {
    const text = alertText({
      issue,
      requestId: "8f3c1a2b-1234",
      reappeared: true,
      at: "2026-12-04T10:00:00.000Z",
    });

    expect(text).toContain("L'error torna a l'API");
    expect(text).toContain("Torna des de:");
    expect(text).toContain("primera vegada 3/11");
    expect(text).toContain("12 ocurrències");
  });

  it("un error nou conserva el «Des de» de sempre", () => {
    const text = alertText({
      issue: { ...issue, reopened_at: null, reopen_count: 0, count: 1 },
      requestId: "8f3c1a2b-1234",
      reappeared: false,
      at: "2026-12-04T10:00:00.000Z",
    });

    expect(text).toContain("Error nou a l'API");
    expect(text).toContain("Des de:");
    expect(text).not.toContain("primera vegada");
  });
});

describe("primer marc de la pila", () => {
  it("reconeix els marcs de Gecko, que no comencen per `at`", () => {
    const stack = [
      "Mapa@https://territori.example/assets/index-abc.js:1:2",
      "altre@https://territori.example/assets/index-abc.js:3:4",
    ].join("\n");

    expect(topFrameOf(stack)).toBe("Mapa@https://territori.example/assets/index-abc.js");
  });

  it("en una pila de V8 una línia de missatge amb `@` no passa davant del marc", () => {
    const stack = [
      "Error: no s'ha pogut contactar amb ops@example.com:443",
      "    at listarHidrants (/app/dist/routes/hidrants.js:10:3)",
    ].join("\n");

    expect(topFrameOf(stack)).toBe("at listarHidrants (/app/dist/routes/hidrants.js)");
  });

  it("sense cap marc no inventa res", () => {
    expect(topFrameOf("Error: només el missatge")).toBeNull();
    expect(topFrameOf(undefined)).toBeNull();
  });
});

describe("context de l'ocurrència", () => {
  it("censura el secret del camí", async () => {
    await app.inject({ method: "GET", url: "/api/prova-secret/secret-del-bot" });

    const issue = MonitoringRepository.listIssues()[0];
    const [event] = MonitoringRepository.listIssueEvents(issue?.id ?? 0);
    expect(event?.context.params).toEqual({ secret: "[REDACTED]" });
    expect(JSON.stringify(event?.context)).not.toContain("secret-del-bot");
  });
});

describe("missatge d'avis", () => {
  it("no duplica l'esquema del domini al panell", () => {
    expect(panelUrl("https://territori.example/")).toBe(
      "https://territori.example/panel?tab=ajustos",
    );
  });

  it("diu la durada en minuts, hores o dies", () => {
    expect(durationText(6 * 60_000)).toBe("6 min");
    expect(durationText(4 * 3_600_000)).toBe("4 h");
    expect(durationText(86_400_000)).toBe("1 dia");
    expect(durationText(3 * 86_400_000)).toBe("3 dies");
  });
});
