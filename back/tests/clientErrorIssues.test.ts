/**
 * Errors del navegador a `monitoring_issues` (origen `client`).
 *
 * El que es fixa aquí: l'agrupació per tipus + camí + primer marc, el comptador,
 * un sol event complet per fingerprint cada cinc minuts i que aquestes files no
 * comptin per a les regles del backend (`issues_burst`).
 */
import { beforeEach, describe, expect, it } from "vitest";

import { db } from "../src/db/index.js";
import { MonitoringRepository } from "../src/db/repositories/monitoringRepository.js";
import { monitoringEvents, monitoringIssues } from "../src/db/schema.js";
import {
  clientFingerprint,
  recordClientError,
  UNKNOWN_ROUTE,
} from "../src/services/clientErrorIssues.js";

const AT = "2026-12-04T10:00:00.000Z";

const deps = {
  clock: { nowIso: () => AT },
  notifier: {
    notifyAdmins: () => Promise.resolve(),
    notifyAdf: () => Promise.resolve(),
  },
};

const STACK = "TypeError: boom\n    at Mapa (src/features/map/MapView.tsx:42:9)";

beforeEach(() => {
  db.delete(monitoringEvents).run();
  db.delete(monitoringIssues).run();
});

describe("desar un error del navegador", () => {
  it("obre la fila amb origen client i un event complet", async () => {
    await recordClientError(
      { kind: "error", message: "boom", stack: STACK, route: "/mapa", requestId: "req-1" },
      deps,
    );

    const [issue] = MonitoringRepository.listIssues();
    expect(issue).toMatchObject({
      origin: "client",
      code: "CLIENT_ERROR",
      method: "PAGE",
      route: "/mapa",
      count: 1,
      top_frame: "at Mapa (src/features/map/MapView.tsx)",
    });
    expect(issue?.fingerprint).toBe(
      clientFingerprint({
        kind: "error",
        route: "/mapa",
        topFrame: "at Mapa (src/features/map/MapView.tsx)",
      }),
    );

    const events = MonitoringRepository.listIssueEvents(issue!.id);
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      request_id: "req-1",
      user_id: null,
      // No hi ha resposta HTTP darrere d'un error del navegador.
      status_code: 0,
      stack: STACK,
    });
  });

  it("sense simbolització desa la pila tal com ha arribat", async () => {
    const raw = "TypeError: boom\n    at f (http://localhost/assets/index-abc.js:1:2)";

    await recordClientError(
      { kind: "error", message: "boom", stack: raw, route: "/mapa", requestId: "req-raw" },
      deps,
      { symbolicate: false },
    );

    const [issue] = MonitoringRepository.listIssues();
    const [event] = MonitoringRepository.listIssueEvents(issue!.id);
    // És el camí de la cua plena: val més la pila minificada que cap fila.
    expect(event?.stack).toBe(raw);
  });

  it("agrupa la repetició i no desa un event cada cop", async () => {
    const input = {
      kind: "error" as const,
      message: "boom",
      stack: STACK,
      route: "/mapa",
      requestId: "req-1",
    };

    await recordClientError(input, deps);
    await recordClientError({ ...input, requestId: "req-2" }, deps);

    const issues = MonitoringRepository.listIssues();
    expect(issues).toHaveLength(1);
    expect(issues[0]?.count).toBe(2);
    expect(MonitoringRepository.listIssueEvents(issues[0]!.id)).toHaveLength(1);
  });

  it("sense camí el desa com a desconegut", async () => {
    await recordClientError(
      {
        kind: "unhandledrejection",
        message: "Failed to fetch",
        stack: null,
        route: null,
        requestId: "r",
      },
      deps,
    );

    const [issue] = MonitoringRepository.listIssues();
    expect(issue).toMatchObject({
      route: UNKNOWN_ROUTE,
      code: "CLIENT_UNHANDLED_REJECTION",
      top_frame: null,
    });
  });

  it("els marcs de Gecko donen fingerprint propi i no cauen a `-`", async () => {
    await recordClientError(
      {
        kind: "error",
        message: "boom",
        stack: "Mapa@src/features/map/MapView.tsx:1:2",
        route: "/mapa",
        requestId: "req-1",
      },
      deps,
    );
    await recordClientError(
      {
        kind: "error",
        message: "boom",
        stack: "Llista@src/features/hidrants/List.tsx:1:2",
        route: "/mapa",
        requestId: "req-2",
      },
      deps,
    );

    // Abans es quedaven tots a `top_frame: null`: una sola fila per ruta i tipus.
    const issues = MonitoringRepository.listIssues();
    expect(issues).toHaveLength(2);
    expect(issues.map((issue) => issue.top_frame)).toEqual(
      expect.arrayContaining([
        "Mapa@src/features/map/MapView.tsx",
        "Llista@src/features/hidrants/List.tsx",
      ]),
    );
  });

  it("no compta per a les regles ni el digest del backend", async () => {
    await recordClientError(
      { kind: "boundary", message: "boom", stack: STACK, route: "/mapa", requestId: "r" },
      deps,
    );

    expect(MonitoringRepository.issuesSince("2026-12-04T00:00:00.000Z").total).toBe(0);
    expect(MonitoringRepository.issuesSince("2026-12-04T00:00:00.000Z", "client").total).toBe(1);
  });
});
