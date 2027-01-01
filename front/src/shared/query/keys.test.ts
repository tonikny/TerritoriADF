import { describe, expect, it } from "vitest";

import { queryKeys, viewerKey } from "./keys";

describe("queryKeys", () => {
  it("construeix les claus amb l'ADF i el visor a totes les dades dependents", () => {
    expect(queryKeys.adfBoundary(278)).toEqual(["adf-boundary", 278]);
    expect(queryKeys.users("u1:coordinador")).toEqual(["users", "u1:coordinador"]);
    expect(queryKeys.telegramStatus(278, "u1:coordinador")).toEqual([
      "telegram-status",
      278,
      "u1:coordinador",
    ]);
    expect(queryKeys.hidrants(278, "u1:coordinador")).toEqual(["hidrants", 278, "u1:coordinador"]);
    expect(queryKeys.hidrantHistory("h1", 278, "u1:coordinador")).toEqual([
      "hidrants",
      278,
      "u1:coordinador",
      "history",
      "h1",
    ]);
    expect(queryKeys.incidencies(278, "u1:coordinador", true)).toEqual([
      "incidencies",
      278,
      "u1:coordinador",
      "tancades",
    ]);
    expect(queryKeys.incidenciesPrefix(278, "u1:coordinador")).toEqual([
      "incidencies",
      278,
      "u1:coordinador",
    ]);
    expect(queryKeys.incidencia("i1", 278, "u1:coordinador")).toEqual([
      "incidencia",
      "i1",
      278,
      "u1:coordinador",
    ]);
    expect(queryKeys.puntsInteres(278, "u1:coordinador")).toEqual([
      "punts-interes",
      278,
      "u1:coordinador",
    ]);
    expect(queryKeys.puntsInteresPrefix(278, "u1:coordinador")).toEqual([
      "punts-interes",
      278,
      "u1:coordinador",
    ]);
    expect(queryKeys.puntInteres("p1", 278, "u1:coordinador")).toEqual([
      "punts-interes",
      278,
      "u1:coordinador",
      "detail",
      "p1",
    ]);
  });

  it("construeix les claus d'agenda i tasques", () => {
    expect(queryKeys.agenda(278, "u1:coordinador", "2026-12-01", "2026-12-31")).toEqual([
      "agenda",
      278,
      "u1:coordinador",
      "2026-12-01",
      "2026-12-31",
    ]);
    expect(queryKeys.agendaPrefix(278, "u1:coordinador")).toEqual([
      "agenda",
      278,
      "u1:coordinador",
    ]);
    expect(queryKeys.agendaSummary(278, "u1:coordinador", "2026-12-01", "2026-12-31")).toEqual([
      "agenda",
      278,
      "u1:coordinador",
      "summary",
      "2026-12-01",
      "2026-12-31",
    ]);
    expect(queryKeys.agendaSummaryPrefix(278, "u1:coordinador")).toEqual([
      "agenda",
      278,
      "u1:coordinador",
      "summary",
    ]);
    expect(queryKeys.agendaTasks(278, "u1:coordinador")).toEqual([
      "agenda-tasks",
      278,
      "u1:coordinador",
    ]);
    expect(queryKeys.agendaTasksPrefix(278, "u1:coordinador")).toEqual([
      "agenda-tasks",
      278,
      "u1:coordinador",
    ]);
  });

  it("construeix les claus de federació, seguiment i monitoratge", () => {
    expect(queryKeys.myFederation("u1:coordinador")).toEqual(["federation", "u1:coordinador"]);
    expect(queryKeys.federationAnnouncements(1, "u1:coordinador")).toEqual([
      "federation-announcements",
      1,
      "u1:coordinador",
    ]);
    expect(queryKeys.federationsAdmin("u1:coordinador")).toEqual([
      "federations-admin",
      "u1:coordinador",
    ]);
    expect(queryKeys.osmPending(278, "u1:coordinador")).toEqual([
      "osm-pending",
      278,
      "u1:coordinador",
    ]);
    expect(queryKeys.trackingStatus("u1:coordinador")).toEqual([
      "tracking-status",
      "u1:coordinador",
    ]);
    expect(queryKeys.trackingPositions("u1:coordinador")).toEqual([
      "tracking-positions",
      "u1:coordinador",
    ]);
    expect(queryKeys.monitoringOverview(7)).toEqual(["monitoring", "overview", 7]);
    expect(queryKeys.monitoringIssues("open")).toEqual(["monitoring", "issues", "open"]);
    expect(queryKeys.monitoringIssueEvents(3)).toEqual(["monitoring", "events", 3]);
    expect(queryKeys.monitoringAccess("ok", "admin")).toEqual([
      "monitoring",
      "access",
      "ok",
      "admin",
    ]);
  });

  it("deriva la signatura del visor i tracta la sessió absent com anònima", () => {
    expect(viewerKey({ id: "u1", role: "coordinador" })).toBe("u1:coordinador");
    expect(viewerKey(null)).toBe("anon");
  });
});
