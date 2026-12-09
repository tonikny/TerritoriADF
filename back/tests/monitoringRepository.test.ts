import { sql } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";

import type { AccessEvent, RequestStat } from "@territoriadf/contracts/monitoring";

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

/**
 * Cada fitxer de test té la seva BD ja migrada (`tests/setupDb.ts`), així que
 * aquest fitxer només ha de buidar les taules del monitoratge entre tests.
 */
beforeEach(() => {
  db.delete(monitoringEvents).run();
  db.delete(monitoringIssues).run();
  db.delete(accessEvents).run();
  db.delete(requestStats).run();
  db.delete(userActivityDaily).run();
  db.delete(monitoringMeta).run();
});

const AT = "2026-12-04T10:00:00.000Z";

const errorInput = {
  fingerprint: "INTERNAL_ERROR|GET|/api/hidrants",
  origin: "server" as const,
  code: "INTERNAL_ERROR",
  method: "GET",
  route: "/api/hidrants",
  message: "boom",
  top_frame: null,
  at: AT,
};

const accessEvent = (overrides: Partial<AccessEvent> = {}): AccessEvent => ({
  at: AT,
  kind: "login",
  result: "ok",
  user_id: "user-admin",
  username: "admin",
  ip: "203.0.113.5",
  user_agent: "vitest",
  request_id: "req-1",
  ...overrides,
});

const statRow = (overrides: Partial<RequestStat> = {}): RequestStat => ({
  day: "2026-12-04",
  method: "GET",
  route: "/api/hidrants",
  count: 1,
  errors: 0,
  total_ms: 25,
  max_ms: 25,
  slow_count: 0,
  ms_le_50: 1,
  ms_le_100: 0,
  ms_le_300: 0,
  ms_le_1000: 0,
  ...overrides,
});

describe("errors agrupats", () => {
  it("obre el fingerprint amb comptador 1 i estat open", () => {
    const { issue, created } = MonitoringRepository.recordIssue(errorInput);

    expect(created).toBe(true);
    expect(issue.count).toBe(1);
    expect(issue.status).toBe("open");
    expect(issue.first_seen).toBe(AT);
    expect(issue.last_seen).toBe(AT);
    expect(issue.last_alert_at).toBeNull();
  });

  it("agrupa la repetició al mateix fingerprint, sense duplicar la fila", () => {
    const first = MonitoringRepository.recordIssue(errorInput);
    const second = MonitoringRepository.recordIssue({
      ...errorInput,
      message: "boom (2)",
      at: "2026-12-04T10:05:00.000Z",
    });

    expect(second.created).toBe(false);
    expect(second.issue.id).toBe(first.issue.id);
    expect(second.issue.count).toBe(2);
    expect(second.issue.first_seen).toBe(AT);
    expect(second.issue.last_seen).toBe("2026-12-04T10:05:00.000Z");
    expect(MonitoringRepository.listIssues()).toHaveLength(1);
  });

  it("desa les ocurrències completes per ordre i les esborra amb l'error", () => {
    const { issue } = MonitoringRepository.recordIssue(errorInput);

    MonitoringRepository.addEvent({
      id: "event-1",
      issue_id: issue.id,
      at: "2026-12-04T10:00:00.000Z",
      request_id: "req-1",
      user_id: null,
      status_code: 500,
      stack: "Error: boom\\n    at handler (/app/src/routes/hidrants.ts:1:1)",
      context: { params: { id: "abc" }, query: ["page"], content_type: "application/json" },
    });
    MonitoringRepository.addEvent({
      id: "event-2",
      issue_id: issue.id,
      at: "2026-12-04T10:01:00.000Z",
      request_id: "req-2",
      user_id: "user-admin",
      status_code: 500,
      stack: null,
      context: {},
    });

    const events = MonitoringRepository.listIssueEvents(issue.id);
    expect(events.map((event) => event.id)).toEqual(["event-2", "event-1"]);
    expect(events[1]?.context.query).toEqual(["page"]);

    // La FK és ON DELETE CASCADE: sense error agrupat no hi ha ocurrències.
    db.delete(monitoringIssues).run();
    expect(MonitoringRepository.listIssueEvents(issue.id)).toHaveLength(0);
  });

  it("marca l'últim avís de Telegram del fingerprint", () => {
    const { issue } = MonitoringRepository.recordIssue(errorInput);

    MonitoringRepository.markIssueAlerted(issue.id, "2026-12-04T10:10:00.000Z");

    expect(MonitoringRepository.findIssueById(issue.id)?.last_alert_at).toBe(
      "2026-12-04T10:10:00.000Z",
    );
  });

  it("marca un error com a resolt i en reobrir-lo esborra la resolució", () => {
    const { issue } = MonitoringRepository.recordIssue(errorInput);

    const resolved = MonitoringRepository.setIssueStatus(issue.id, "resolved", {
      at: "2026-12-04T11:00:00.000Z",
      resolvedBy: "user-admin",
    });
    expect(resolved?.status).toBe("resolved");
    expect(resolved?.resolved_at).toBe("2026-12-04T11:00:00.000Z");
    expect(resolved?.resolved_by).toBe("user-admin");

    const reopened = MonitoringRepository.setIssueStatus(issue.id, "open", {
      at: "2026-12-04T12:00:00.000Z",
      resolvedBy: null,
    });
    expect(reopened?.resolved_at).toBeNull();
    expect(reopened?.resolved_by).toBeNull();
    expect(MonitoringRepository.listIssues({ status: "open" })).toHaveLength(1);
    expect(MonitoringRepository.listIssues({ status: "resolved" })).toHaveLength(0);
  });

  it("reobri automàticament un error resolt quan recidiva", () => {
    const { issue } = MonitoringRepository.recordIssue(errorInput);

    // El marca com a resolt.
    MonitoringRepository.setIssueStatus(issue.id, "resolved", {
      at: "2026-12-04T11:00:00.000Z",
      resolvedBy: "user-admin",
    });

    // El mateix fingerprint torna a aparèixer.
    const recurred = MonitoringRepository.recordIssue(errorInput);

    // La reaparició el reobre i esborra la resolució anterior.
    expect(recurred.issue.status).toBe("open");
    expect(recurred.issue.resolved_at).toBeNull();
    expect(recurred.issue.resolved_by).toBeNull();
    expect(recurred.issue.count).toBe(2);
    expect(recurred.issue.reopened_at).toBe(AT);
    expect(recurred.issue.reopen_count).toBe(1);
    expect(MonitoringRepository.listIssues({ status: "open" })).toHaveLength(1);
    expect(MonitoringRepository.listIssues({ status: "resolved" })).toHaveLength(0);
  });

  it("un error ignorat no es reobre quan recidiva, però compta les noves", () => {
    const { issue } = MonitoringRepository.recordIssue(errorInput);

    // El marca com a ignorat.
    MonitoringRepository.setIssueStatus(issue.id, "ignored", {
      at: "2026-12-04T11:00:00.000Z",
      resolvedBy: "user-admin",
    });

    // El mateix fingerprint torna a aparèixer.
    const recurred = MonitoringRepository.recordIssue(errorInput);

    // ADR 0026: ignorar és permanent; la foto del comptador és el que diu que
    // hi ha una ocurrència nova.
    expect(recurred.issue.status).toBe("ignored");
    expect(recurred.issue.count).toBe(2);
    expect(recurred.issue.dismissed_count).toBe(1);
    expect(recurred.issue.reopened_at).toBeNull();
    expect(recurred.issue.reopen_count).toBe(0);
    expect(MonitoringRepository.listIssues({ status: "open" })).toHaveLength(0);
    expect(MonitoringRepository.countIgnoredWithNews()).toBe(1);
  });
});

describe("índexs", () => {
  /** El pla d'una consulta, com una sola línia per poder-hi buscar el nom. */
  const planOf = (query: ReturnType<typeof sql>): string =>
    (db.all(query) as { detail: string }[]).map((row) => row.detail).join("\n");

  it("el filtre per estat i el recompte per resultat fan servir els índexs", () => {
    expect(
      planOf(
        sql`EXPLAIN QUERY PLAN SELECT id FROM monitoring_issues WHERE status = 'open' ORDER BY last_seen DESC LIMIT 50`,
      ),
    ).toContain("idx_monitoring_issues_status_last_seen");

    expect(
      planOf(
        sql`EXPLAIN QUERY PLAN SELECT count(*) FROM access_events WHERE result = 'fail' AND at >= '2026-12-01'`,
      ),
    ).toContain("idx_access_events_result_at");
  });
});

describe("supressió d'un usuari", () => {
  it("esborra els accessos i l'activitat i deixa els errors sense amo", () => {
    const { issue } = MonitoringRepository.recordIssue(errorInput);
    MonitoringRepository.addEvent({
      id: "event-user",
      issue_id: issue.id,
      at: AT,
      request_id: "req-1",
      user_id: "user-admin",
      status_code: 500,
      stack: null,
      context: {},
    });
    MonitoringRepository.recordAccess(accessEvent());
    MonitoringRepository.recordAccess(
      accessEvent({ user_id: null, username: "278/999", result: "fail" }),
    );
    MonitoringRepository.upsertActivity([
      { day: "2026-12-04", user_id: "user-admin", requests: 3, last_at: AT },
    ]);

    expect(MonitoringRepository.purgeUser("user-admin")).toEqual({
      access: 1,
      activity: 1,
      events: 1,
    });

    // L'intent fallit amb el seu nom no és seu (`user_id` nul): es queda.
    expect(MonitoringRepository.listAccess().map((row) => row.username)).toEqual(["278/999"]);
    expect(MonitoringRepository.listActivity()).toHaveLength(0);
    expect(MonitoringRepository.listIssueEvents(issue.id)[0]?.user_id).toBeNull();
    // L'error és evidència del sistema i no marxa amb l'usuari.
    expect(MonitoringRepository.listIssues()).toHaveLength(1);
  });
});

describe("accessos", () => {
  it("filtra per resultat i per usuari", () => {
    MonitoringRepository.recordAccess(accessEvent());
    MonitoringRepository.recordAccess(
      accessEvent({ result: "fail", user_id: null, username: "278/999", request_id: "req-2" }),
    );

    expect(MonitoringRepository.listAccess()).toHaveLength(2);
    expect(MonitoringRepository.listAccess({ result: "fail" })).toHaveLength(1);
    expect(MonitoringRepository.listAccess({ username: "278/999" })[0]?.user_id).toBeNull();
    expect(MonitoringRepository.listAccess({ result: "blocked" })).toHaveLength(0);
  });
});

describe("resum de peticions", () => {
  it("acumula els buckets amb onConflictDoUpdate", () => {
    MonitoringRepository.upsertStats([statRow()]);
    MonitoringRepository.upsertStats([
      statRow({ count: 2, errors: 1, total_ms: 900, max_ms: 800, ms_le_1000: 2 }),
    ]);

    const [stat] = MonitoringRepository.listStats({ from: "2026-12-04" });
    expect(stat?.count).toBe(3);
    expect(stat?.errors).toBe(1);
    expect(stat?.total_ms).toBe(925);
    expect(stat?.max_ms).toBe(800);
    // Les dues files hi porten el bucket per defecte (1 + 1).
    expect(stat?.ms_le_50).toBe(2);
    expect(stat?.ms_le_1000).toBe(2);
  });

  it("separa el resum per ruta, mètode i dia", () => {
    MonitoringRepository.upsertStats([
      statRow(),
      statRow({ method: "POST" }),
      statRow({ route: "<unmatched>" }),
      statRow({ day: "2026-12-03" }),
    ]);

    expect(MonitoringRepository.listStats()).toHaveLength(4);
    expect(MonitoringRepository.listStats({ to: "2026-12-03" })).toHaveLength(1);
  });

  it("acumula l'activitat per usuari i conserva l'última hora", () => {
    MonitoringRepository.upsertActivity([
      {
        day: "2026-12-04",
        user_id: "user-admin",
        requests: 2,
        last_at: "2026-12-04T10:00:00.000Z",
      },
    ]);
    MonitoringRepository.upsertActivity([
      {
        day: "2026-12-04",
        user_id: "user-admin",
        requests: 3,
        last_at: "2026-12-04T11:00:00.000Z",
      },
    ]);

    const [activity] = MonitoringRepository.listActivity();
    expect(activity?.requests).toBe(5);
    expect(activity?.last_at).toBe("2026-12-04T11:00:00.000Z");
  });

  it("omple `last_at` encara que la fila anterior no en tingui", () => {
    MonitoringRepository.upsertActivity([
      { day: "2026-12-04", user_id: "user-sense-hora", requests: 1, last_at: null },
    ]);
    MonitoringRepository.upsertActivity([
      {
        day: "2026-12-04",
        user_id: "user-sense-hora",
        requests: 1,
        last_at: "2026-12-04T10:00:00.000Z",
      },
    ]);

    expect(MonitoringRepository.listActivity()[0]?.last_at).toBe("2026-12-04T10:00:00.000Z");
  });

  it("conserva `last_at` si arriba una mostra sense hora", () => {
    MonitoringRepository.upsertActivity([
      { day: "2026-12-04", user_id: "user-amb-hora", requests: 1, last_at: AT },
    ]);
    MonitoringRepository.upsertActivity([
      {
        day: "2026-12-04",
        user_id: "user-amb-hora",
        requests: 1,
        last_at: null,
      },
    ]);

    expect(MonitoringRepository.listActivity()[0]?.last_at).toBe(AT);
  });
});

describe("monitoring_meta", () => {
  it("desa un valor una sola vegada per clau", () => {
    expect(MonitoringRepository.getMeta("last_tick_at")).toBeNull();

    MonitoringRepository.setMeta("last_tick_at", "2026-12-04T10:00:00.000Z");
    MonitoringRepository.setMeta("last_tick_at", "2026-12-04T10:01:00.000Z");

    expect(MonitoringRepository.getMeta("last_tick_at")).toBe("2026-12-04T10:01:00.000Z");
  });
});

describe("retenció", () => {
  it("minimitza la IP i l'agent dels accessos de més de 30 dies", () => {
    MonitoringRepository.recordAccess(accessEvent({ at: "2026-10-01T00:00:00.000Z" }));
    MonitoringRepository.recordAccess(
      accessEvent({ at: "2026-12-01T00:00:00.000Z", ip: "198.51.100.9" }),
    );

    const options = {
      now: "2026-12-04T04:15:00.000Z",
      eventsBefore: "2026-11-04T00:00:00.000Z",
      accessBefore: "2026-09-05T00:00:00.000Z",
      statsBefore: "2025-10-30",
      activityBefore: "2025-10-30",
      minimizeBefore: "2026-11-04T00:00:00.000Z",
    };

    expect(MonitoringRepository.applyRetention(options).minimized).toBe(1);

    const rows = MonitoringRepository.listAccess();
    const vintage = rows.find((row) => row.at === "2026-10-01T00:00:00.000Z");
    const recent = rows.find((row) => row.at === "2026-12-01T00:00:00.000Z");
    expect(vintage?.ip).toBe("203.0.113.0/24");
    expect(vintage?.user_agent).toBeNull();
    expect(recent?.ip).toBe("198.51.100.9");
    expect(recent?.user_agent).toBe("vitest");

    // Idempotent: la segona passada no torna a tocar el que ja està minimitzat.
    expect(MonitoringRepository.applyRetention(options).minimized).toBe(0);
  });

  it("esborra el que ha caducat, conserva el fresc i no toca els errors", () => {
    const { issue } = MonitoringRepository.recordIssue(errorInput);
    MonitoringRepository.addEvent({
      id: "event-vell",
      issue_id: issue.id,
      at: "2026-10-01T00:00:00.000Z",
      request_id: null,
      user_id: null,
      status_code: 500,
      stack: null,
      context: {},
    });
    MonitoringRepository.addEvent({
      id: "event-fresc",
      issue_id: issue.id,
      at: "2026-12-01T00:00:00.000Z",
      request_id: null,
      user_id: null,
      status_code: 500,
      stack: null,
      context: {},
    });

    MonitoringRepository.recordAccess(accessEvent({ at: "2026-01-01T00:00:00.000Z" }));
    MonitoringRepository.recordAccess(accessEvent({ at: "2026-11-30T00:00:00.000Z" }));

    MonitoringRepository.upsertStats([
      statRow({ day: "2025-10-01" }),
      statRow({ day: "2026-12-01" }),
    ]);

    const removed = MonitoringRepository.applyRetention({
      now: "2026-12-04T04:15:00.000Z",
      eventsBefore: "2026-11-04T00:00:00.000Z",
      accessBefore: "2026-06-07T00:00:00.000Z",
      statsBefore: "2025-10-30",
      activityBefore: "2025-10-30",
      minimizeBefore: "2026-11-04T00:00:00.000Z",
    });

    // El vell s'esborra abans que la minimització hi passi.
    expect(removed).toEqual({
      events: 1,
      access: 1,
      minimized: 0,
      stats: 1,
      leaflet: 0,
      activity: 0,
    });
    expect(MonitoringRepository.listIssueEvents(issue.id).map((event) => event.id)).toEqual([
      "event-fresc",
    ]);
    expect(MonitoringRepository.listAccess()).toHaveLength(1);
    expect(MonitoringRepository.listStats()).toHaveLength(1);
    expect(MonitoringRepository.listIssues()).toHaveLength(1);
    expect(MonitoringRepository.getMeta("last_retention_at")).toBe("2026-12-04T04:15:00.000Z");
  });
});
