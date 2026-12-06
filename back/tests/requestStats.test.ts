/**
 * Mètriques de peticions (pas 4 del monitoratge): buffer en memòria, abocament
 * síncron, frontera del dia a `Europe/Madrid` i retenció diària dins del mateix
 * interval de 60 s.
 */
import type { FastifyInstance } from "fastify";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { db } from "../src/db/index.js";
import { MonitoringRepository } from "../src/db/repositories/monitoringRepository.js";
import { accessEvents, monitoringMeta, requestStats, userActivityDaily } from "../src/db/schema.js";
import {
  dayOf,
  flushStats,
  isExcludedRoute,
  recordRequest,
  resetStats,
  runRetentionIfDue,
} from "../src/plugins/metrics.js";
import type { Clock } from "../src/ports.js";
import { defaultDeps } from "../src/services/deps.js";
import { createTestApp, loginCookie } from "./helpers/app.js";
import { COORD_278_ID, resetWorld } from "./helpers/db.js";

let app: FastifyInstance;

/** Rellotge fix: la frontera del dia i la retenció necessiten una hora exacta. */
function clockAt(iso: string): Clock & { set: (next: string) => void } {
  let current = iso;
  return {
    nowIso: () => current,
    set: (next) => {
      current = next;
    },
  };
}

beforeAll(async () => {
  app = await createTestApp();

  // Rutes de prova per mesurar errors i latència. S'han de registrar abans de la
  // primera injecció: Fastify no accepta rutes noves amb la instància ja llesta.
  app.get("/api/prova-stats-500", async () => {
    throw new Error("prova de mètriques");
  });
  app.get("/api/prova-stats-lenta", async () => {
    await new Promise((resolve) => setTimeout(resolve, 1_100));
    return { ok: true };
  });
});

afterAll(async () => {
  await app.close();
});

beforeEach(() => {
  resetWorld();
  db.delete(requestStats).run();
  db.delete(userActivityDaily).run();
  db.delete(accessEvents).run();
  db.delete(monitoringMeta).run();
  resetStats();
});

describe("buffer i flush", () => {
  it("compta a la memòria i només escriu a la BD quan es fa el flush", async () => {
    await app.inject({ method: "GET", url: "/api/hidrants?adf=278" });
    await app.inject({ method: "GET", url: "/api/hidrants?adf=278" });

    // Encara no hi ha res desat: el buffer és a memòria.
    expect(MonitoringRepository.listStats()).toHaveLength(0);

    flushStats();

    const [row] = MonitoringRepository.listStats();
    expect(row).toMatchObject({ method: "GET", route: "/api/hidrants", count: 2, errors: 0 });
    expect(row?.day).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(row?.total_ms).toBeGreaterThanOrEqual(0);
  });

  it("compta els 404 de rutes inexistents com a <unmatched>", async () => {
    const response = await app.inject({ method: "GET", url: "/api/no-existeix" });
    expect(response.statusCode).toBe(404);

    flushStats();

    const [row] = MonitoringRepository.listStats();
    expect(row).toMatchObject({ route: "<unmatched>", count: 1, errors: 0 });
  });

  it("compta els 5xx com a errors i les peticions lentes", async () => {
    expect((await app.inject({ method: "GET", url: "/api/prova-stats-500" })).statusCode).toBe(500);
    expect((await app.inject({ method: "GET", url: "/api/prova-stats-lenta" })).statusCode).toBe(
      200,
    );

    flushStats();

    const rows = MonitoringRepository.listStats();
    expect(rows.find((row) => row.route === "/api/prova-stats-500")).toMatchObject({
      count: 1,
      errors: 1,
      slow_count: 0,
    });
    const slow = rows.find((row) => row.route === "/api/prova-stats-lenta");
    expect(slow?.slow_count).toBe(1);
    expect(slow?.max_ms).toBeGreaterThanOrEqual(1_000);
  });

  it("compta els buckets de latència i en treu el p95", () => {
    for (const durationMs of [20, 90, 200, 1_500]) {
      recordRequest({
        at: "2026-12-04T10:00:00.000Z",
        method: "GET",
        route: "/api/hidrants",
        statusCode: 200,
        durationMs,
        userId: null,
      });
    }

    flushStats();

    const [row] = MonitoringRepository.listStats();
    expect(row).toMatchObject({
      count: 4,
      slow_count: 1,
      ms_le_50: 1,
      ms_le_100: 2,
      ms_le_300: 3,
      ms_le_1000: 3,
    });
  });

  it("apunta l'activitat del dia només quan hi ha usuari", async () => {
    const cookie = await loginCookie(app, "278/001");
    await app.inject({ method: "GET", url: "/api/auth/me", headers: { cookie } });

    flushStats();

    const activity = MonitoringRepository.listActivity();
    expect(activity).toHaveLength(1);
    expect(activity[0]).toMatchObject({ user_id: COORD_278_ID, requests: 1 });
    expect(activity[0]?.last_at).toBeTruthy();
  });

  it("el flush del tancament buida el buffer i no duplica comptes", async () => {
    await app.inject({ method: "GET", url: "/api/hidrants?adf=278" });

    // El que fa `shutdown()` de `server.ts` abans de `process.exit(0)`.
    flushStats();
    flushStats();

    const [row] = MonitoringRepository.listStats();
    expect(row?.count).toBe(1);
  });
});

describe("exclusions", () => {
  it("no compta /healthz, /readyz ni el SSE de seguiment", async () => {
    await app.inject({ method: "GET", url: "/healthz" });
    await app.inject({ method: "GET", url: "/readyz" });

    flushStats();
    expect(MonitoringRepository.listStats()).toHaveLength(0);
    expect(MonitoringRepository.listActivity()).toHaveLength(0);

    // El SSE no es pot injectar sense deixar el flux obert: es mira la llista,
    // que és el que fa servir el hook.
    expect(isExcludedRoute("/api/tracking/stream")).toBe(true);
    expect(isExcludedRoute("/api/hidrants")).toBe(false);
  });
});

describe("dia local", () => {
  it("talla el dia a Europe/Madrid i no a UTC", async () => {
    // 23:59 i 00:01 a Madrid del 4 al 5 de desembre: en UTC encara seria dia 4.
    expect(dayOf("2026-12-04T22:59:00.000Z")).toBe("2026-12-04");
    expect(dayOf("2026-12-04T23:01:00.000Z")).toBe("2026-12-05");

    const clock = clockAt("2026-12-04T22:59:00.000Z");
    const boundaryApp = await createTestApp({ services: { clock } });
    try {
      await boundaryApp.inject({ method: "GET", url: "/api/hidrants?adf=278" });
      clock.set("2026-12-04T23:01:00.000Z");
      await boundaryApp.inject({ method: "GET", url: "/api/hidrants?adf=278" });
    } finally {
      await boundaryApp.close();
    }

    flushStats();

    const days = MonitoringRepository.listStats()
      .map((row) => `${row.day} (${row.count})`)
      .sort();
    expect(days).toEqual(["2026-12-04 (1)", "2026-12-05 (1)"]);
  });
});

describe("retenció", () => {
  it("esborra el que ha caducat i només corre un cop al dia", () => {
    MonitoringRepository.upsertStats([
      {
        day: "2024-01-01",
        method: "GET",
        route: "/vella",
        count: 1,
        errors: 0,
        total_ms: 5,
        max_ms: 5,
        slow_count: 0,
        ms_le_50: 1,
        ms_le_100: 0,
        ms_le_300: 0,
        ms_le_1000: 0,
      },
      {
        day: "2026-12-03",
        method: "GET",
        route: "/recent",
        count: 1,
        errors: 0,
        total_ms: 5,
        max_ms: 5,
        slow_count: 0,
        ms_le_50: 1,
        ms_le_100: 0,
        ms_le_300: 0,
        ms_le_1000: 0,
      },
    ]);
    for (const at of ["2025-01-01T10:00:00.000Z", "2026-12-03T10:00:00.000Z"]) {
      MonitoringRepository.recordAccess({
        at,
        kind: "login",
        result: "ok",
        user_id: null,
        username: "278/001",
        ip: "127.0.0.1",
        user_agent: null,
        request_id: null,
      });
    }

    // 06:00 a Madrid del 4 de desembre.
    const clock = clockAt("2026-12-04T05:00:00.000Z");
    expect(runRetentionIfDue({ ...defaultDeps, clock })).toBe(true);

    expect(MonitoringRepository.listStats().map((row) => row.route)).toEqual(["/recent"]);
    expect(MonitoringRepository.listAccess().map((row) => row.at)).toEqual([
      "2026-12-03T10:00:00.000Z",
    ]);

    // Ja s'ha fet avui: la segona passada no torna a esborrar res.
    expect(runRetentionIfDue({ ...defaultDeps, clock })).toBe(false);
  });

  it("no corre abans de les 04:15 locals", () => {
    // 04:10 a Madrid: els backups de les 04:00 encara poden estar en marxa.
    const clock = clockAt("2026-12-04T03:10:00.000Z");
    expect(runRetentionIfDue({ ...defaultDeps, clock })).toBe(false);
    expect(MonitoringRepository.getMeta("last_retention_at")).toBeNull();
  });
});
