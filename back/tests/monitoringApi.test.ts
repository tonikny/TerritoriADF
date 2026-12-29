/**
 * API del monitoratge (pas 5): les cinc rutes de lectura, totes amb el permís
 * `view_monitoring` (només admin) i amb `Cache-Control: no-store`.
 */
import { randomUUID } from "node:crypto";
import type {
  AccessEvent,
  AccessEventResult,
  MonitoringIssue,
  MonitoringIssueEvents,
  MonitoringIssueList,
  MonitoringOverview,
  RequestStat,
} from "@territoriadf/contracts/monitoring";
import type { FastifyInstance } from "fastify";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { db } from "../src/db/index.js";
import { MonitoringRepository } from "../src/db/repositories/monitoringRepository.js";
import {
  removeAttachmentFile,
  writeAttachmentFile,
} from "../src/services/federationAttachmentStore.js";
import {
  accessEvents,
  monitoringEvents,
  monitoringIssues,
  monitoringMeta,
  requestStats,
  userActivityDaily,
} from "../src/db/schema.js";
import { dayOf, resetStats, subtractDays } from "../src/plugins/metrics.js";
import { config } from "../src/utils/config.js";
import { createTestApp, loginCookie } from "./helpers/app.js";
import { ADMIN_ID, COORD_278_ID, resetWorld } from "./helpers/db.js";

let app: FastifyInstance;
let adminCookie: string;
let coordCookie: string;

beforeAll(async () => {
  app = await createTestApp();
  // Les cookies de sessió segueixen valides després de cada `resetWorld()`
  // (els ids d'usuari són estables), així que el login es fa un sol cop.
  resetWorld();
  adminCookie = await loginCookie(app, "admin");
  coordCookie = await loginCookie(app, "278/001");
});

afterAll(async () => {
  await app.close();
});

beforeEach(async () => {
  resetWorld();
  db.delete(monitoringEvents).run();
  db.delete(monitoringIssues).run();
  db.delete(requestStats).run();
  db.delete(userActivityDaily).run();
  db.delete(accessEvents).run();
  db.delete(monitoringMeta).run();
  resetStats();
});

function seedIssue(
  overrides: Partial<Parameters<typeof MonitoringRepository.recordIssue>[0]> = {},
) {
  return MonitoringRepository.recordIssue({
    fingerprint: "INTERNAL_ERROR|GET|/api/hidrants/:id",
    origin: "server",
    code: "INTERNAL_ERROR",
    method: "GET",
    route: "/api/hidrants/:id",
    message: "boom",
    top_frame: "src/routes/hidrants.ts:10:3",
    at: "2026-12-04T09:00:00.000Z",
    ...overrides,
  }).issue;
}

function seedAccess(options: { result: AccessEventResult; username?: string; at?: string }): void {
  MonitoringRepository.recordAccess({
    at: options.at ?? new Date().toISOString(),
    kind: "login",
    result: options.result,
    user_id: null,
    username: options.username ?? "278/001",
    ip: "127.0.0.1",
    user_agent: "prova",
    request_id: null,
  });
}

function stat(day: string, overrides: Partial<RequestStat> = {}): RequestStat {
  return {
    day,
    method: "GET",
    route: "/api/hidrants",
    count: 1,
    errors: 0,
    total_ms: 10,
    max_ms: 10,
    slow_count: 0,
    ms_le_50: 1,
    ms_le_100: 0,
    ms_le_300: 0,
    ms_le_1000: 0,
    ...overrides,
  };
}

describe("permís", () => {
  it("respon 401 sense sessió", async () => {
    const response = await app.inject({ method: "GET", url: "/api/monitoring/overview" });

    expect(response.statusCode).toBe(401);
  });

  it("respon 403 a un coordinador a les cinc rutes", async () => {
    const issue = seedIssue();
    const cases = [
      { method: "GET" as const, url: "/api/monitoring/overview" },
      { method: "GET" as const, url: "/api/monitoring/issues" },
      { method: "GET" as const, url: `/api/monitoring/issues/${issue.id}/events` },
      {
        method: "PATCH" as const,
        url: `/api/monitoring/issues/${issue.id}`,
        payload: { status: "resolved" },
      },
      { method: "GET" as const, url: "/api/monitoring/access" },
    ];

    for (const call of cases) {
      const response = await app.inject({ ...call, headers: { cookie: coordCookie } });
      expect(response.statusCode, call.url).toBe(403);
      expect(response.json(), call.url).toMatchObject({ code: "FORBIDDEN" });
    }
  });
});

describe("overview", () => {
  it("resumeix el període: comptadors, sèrie diària, rutes i usuaris", async () => {
    const today = dayOf(new Date().toISOString());
    const yesterday = subtractDays(today, 1);
    const outside = subtractDays(today, 10);

    MonitoringRepository.upsertStats([
      stat(today, { count: 10, errors: 2, total_ms: 200, max_ms: 90, slow_count: 1 }),
      stat(today, { route: "<unmatched>", count: 4 }),
      stat(yesterday, { count: 6 }),
      stat(outside, { count: 99 }),
    ]);
    MonitoringRepository.upsertActivity([
      { day: today, user_id: COORD_278_ID, requests: 7, last_at: `${today}T10:00:00.000Z` },
    ]);
    seedIssue();
    seedAccess({ result: "fail" });
    seedAccess({ result: "blocked" });
    seedAccess({ result: "ok" });

    const response = await app.inject({
      method: "GET",
      url: "/api/monitoring/overview?days=7",
      headers: { cookie: adminCookie },
    });

    expect(response.statusCode).toBe(200);
    expect(response.headers["cache-control"]).toBe("no-store");

    const body = response.json<MonitoringOverview>();
    expect(body.days).toBe(7);
    expect(body.from).toBe(subtractDays(today, 6));
    expect(body.to).toBe(today);

    // La sèrie té un punt per dia, buits inclosos, i el dia de fa 10 no hi entra.
    expect(body.daily).toHaveLength(7);
    expect(body.daily.map((point) => point.day)).toEqual([
      subtractDays(today, 6),
      subtractDays(today, 5),
      subtractDays(today, 4),
      subtractDays(today, 3),
      subtractDays(today, 2),
      yesterday,
      today,
    ]);
    expect(body.daily.at(-1)).toEqual({ day: today, requests: 14, errors: 2 });

    expect(body.counters).toMatchObject({
      requests: 20,
      api_requests: 16,
      api_errors: 2,
      errors: 2,
      slow: 1,
      unmatched: 4,
      // 2 errors sobre 16 peticions d'API: el `<unmatched>` no compta.
      error_rate: 125,
      open_issues: 1,
      active_users: 1,
      failed_logins: 1,
      blocked_logins: 1,
    });

    expect(body.routes[0]).toMatchObject({
      method: "GET",
      route: "/api/hidrants",
      requests: 16,
      errors: 2,
      slow: 1,
      max_ms: 90,
      avg_ms: 13,
    });

    expect(body.users).toEqual([
      {
        user_id: COORD_278_ID,
        username: "278/001",
        requests: 7,
        last_at: `${today}T10:00:00.000Z`,
      },
    ]);

    // Salut del monitor: la IP del registre només és la del client amb `TRUST_PROXY`.
    expect(body.monitor.proxy_trusted).toBe(config.TRUST_PROXY);
  });

  it("inclou el nombre i la mida dels fitxers d'adjunts", async () => {
    writeAttachmentFile("prova-adjunt", Buffer.alloc(1234));
    try {
      const response = await app.inject({
        method: "GET",
        url: "/api/monitoring/overview?days=7",
        headers: { cookie: adminCookie },
      });

      expect(response.statusCode).toBe(200);
      const { storage } = response.json<MonitoringOverview>();
      expect(storage.attachment_count).toBe(1);
      expect(storage.attachment_bytes).toBe(1234);
      expect(storage.database_bytes).toBeGreaterThan(0);
      expect(storage.total_bytes).toBe((storage.database_bytes ?? 0) + 1234);
    } finally {
      removeAttachmentFile("prova-adjunt");
    }
  });

  it("accepta la finestra de 30 dies", async () => {
    const response = await app.inject({
      method: "GET",
      url: "/api/monitoring/overview?days=30",
      headers: { cookie: adminCookie },
    });

    const body = response.json<MonitoringOverview>();
    expect(body.days).toBe(30);
    expect(body.daily).toHaveLength(30);
  });

  it("no dilueix la taxa d'errors amb els 404 dels bots", async () => {
    const today = dayOf(new Date().toISOString());

    MonitoringRepository.upsertStats([
      stat(today, { count: 2, errors: 1 }),
      stat(today, { route: "<other>", count: 100, errors: 4 }),
    ]);

    const response = await app.inject({
      method: "GET",
      url: "/api/monitoring/overview?days=7",
      headers: { cookie: adminCookie },
    });

    const body = response.json<MonitoringOverview>();
    expect(body.counters.requests).toBe(102);
    expect(body.counters.api_requests).toBe(2);
    expect(body.counters.errors).toBe(5);
    expect(body.counters.api_errors).toBe(1);
    // 1 error sobre 2 peticions d'API és 500 ‰: els 4 errors del `<other>` no
    // entren ni al numerador ni al denominador (5/102 seria 48 ‰).
    expect(body.counters.error_rate).toBe(500);
  });
});

describe("issues", () => {
  it("llista els errors agrupats i filtra per estat", async () => {
    const open = seedIssue();
    const resolved = seedIssue({ fingerprint: "OTHER|GET|/api/x", route: "/api/x" });
    MonitoringRepository.setIssueStatus(resolved.id, "resolved", {
      at: new Date().toISOString(),
      resolvedBy: ADMIN_ID,
    });

    const all = await app.inject({
      method: "GET",
      url: "/api/monitoring/issues",
      headers: { cookie: adminCookie },
    });
    expect(all.statusCode).toBe(200);
    const body = all.json<MonitoringIssueList>();
    expect(body.issues).toHaveLength(2);
    expect(body.open).toBe(1);

    const onlyOpen = await app.inject({
      method: "GET",
      url: "/api/monitoring/issues?status=open",
      headers: { cookie: adminCookie },
    });
    expect(onlyOpen.json<MonitoringIssueList>().issues.map((issue) => issue.id)).toEqual([open.id]);
  });

  it("retorna les ocurrències amb el requestId i el context", async () => {
    const issue = seedIssue();
    MonitoringRepository.addEvent({
      id: randomUUID(),
      issue_id: issue.id,
      at: "2026-12-04T09:05:00.000Z",
      request_id: "8f3c1a2b",
      user_id: COORD_278_ID,
      status_code: 500,
      stack: "Error: boom\n    at x",
      context: { params: { id: "h1" }, query: ["adf"] },
    });

    const response = await app.inject({
      method: "GET",
      url: `/api/monitoring/issues/${issue.id}/events`,
      headers: { cookie: adminCookie },
    });

    expect(response.statusCode).toBe(200);
    const body = response.json<MonitoringIssueEvents>();
    expect(body.issue.id).toBe(issue.id);
    expect(body.events[0]).toMatchObject({ request_id: "8f3c1a2b", status_code: 500 });
    expect(body.events[0]?.context.params).toEqual({ id: "h1" });
  });

  it("respon 404 si l'error no existeix", async () => {
    const response = await app.inject({
      method: "GET",
      url: "/api/monitoring/issues/9999/events",
      headers: { cookie: adminCookie },
    });

    expect(response.statusCode).toBe(404);
    expect(response.json()).toMatchObject({ code: "NOT_FOUND" });
  });

  it("marca un error com a resolt i reobrir-lo esborra la resolució", async () => {
    const issue = seedIssue();

    const resolved = await app.inject({
      method: "PATCH",
      url: `/api/monitoring/issues/${issue.id}`,
      headers: { cookie: adminCookie },
      payload: { status: "resolved" },
    });
    expect(resolved.statusCode).toBe(200);
    const updated = resolved.json<MonitoringIssue>();
    expect(updated.status).toBe("resolved");
    expect(updated.resolved_at).not.toBeNull();
    expect(updated.resolved_by).toBe(ADMIN_ID);

    const reopened = await app.inject({
      method: "PATCH",
      url: `/api/monitoring/issues/${issue.id}`,
      headers: { cookie: adminCookie },
      payload: { status: "open" },
    });
    expect(reopened.json<MonitoringIssue>()).toMatchObject({
      status: "open",
      resolved_at: null,
      resolved_by: null,
    });
  });

  it("valida els paràmetres de les cinc rutes", async () => {
    const issue = seedIssue();

    const badDays = await app.inject({
      method: "GET",
      url: "/api/monitoring/overview?days=14",
      headers: { cookie: adminCookie },
    });
    expect(badDays.statusCode).toBe(400);

    const badStatus = await app.inject({
      method: "PATCH",
      url: `/api/monitoring/issues/${issue.id}`,
      headers: { cookie: adminCookie },
      payload: { status: "tancat" },
    });
    expect(badStatus.statusCode).toBe(400);

    const badId = await app.inject({
      method: "GET",
      url: "/api/monitoring/issues/abc/events",
      headers: { cookie: adminCookie },
    });
    expect(badId.statusCode).toBe(400);
  });
});

describe("access", () => {
  it("filtra per resultat, per usuari i per data", async () => {
    seedAccess({ result: "fail", username: "278/001" });
    seedAccess({ result: "fail", username: "278/002" });
    seedAccess({ result: "blocked", username: "278/002" });

    const failed = await app.inject({
      method: "GET",
      url: "/api/monitoring/access?result=fail",
      headers: { cookie: adminCookie },
    });
    expect(failed.statusCode).toBe(200);
    expect(failed.json<AccessEvent[]>()).toHaveLength(2);

    const byUser = await app.inject({
      method: "GET",
      url: "/api/monitoring/access?username=278/002",
      headers: { cookie: adminCookie },
    });
    expect(byUser.json<AccessEvent[]>()).toHaveLength(2);

    const outside = await app.inject({
      method: "GET",
      url: "/api/monitoring/access?from=2020-01-01&to=2020-01-02",
      headers: { cookie: adminCookie },
    });
    expect(outside.json<AccessEvent[]>()).toHaveLength(0);
  });
});
