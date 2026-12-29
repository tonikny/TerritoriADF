// @vitest-environment jsdom
//
// El panell de monitoratge d'Ajustos: la porta `view_monitoring`, els tres
// blocs, el desplegable d'ocurrències i el canvi d'estat d'un error. Les dades
// arriben mockejades: el que es prova és el que decideix la vista.
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

import { MonitoringPanel } from "./MonitoringPanel";

const state = vi.hoisted(() => ({
  permissions: ["view_monitoring"] as string[],
  setStatus: vi.fn(),
}));

const fixtures = vi.hoisted(() => {
  const lastSeen = new Date(Date.now() - 2 * 60_000).toISOString();
  return {
    lastSeen,
    overview: {
      days: 7,
      from: "2026-11-28",
      to: "2026-12-04",
      counters: {
        requests: 120,
        api_requests: 118,
        api_errors: 3,
        errors: 3,
        slow: 1,
        error_rate: 25,
        p95_ms: 180,
        unmatched: 2,
        open_issues: 1,
        active_users: 4,
        failed_logins: 2,
        blocked_logins: 0,
      },
      daily: [],
      routes: [
        {
          method: "GET",
          route: "/api/hidrants",
          requests: 120,
          errors: 3,
          slow: 1,
          avg_ms: 18,
          max_ms: 240,
        },
      ],
      users: [],
      leaflet: [
        { reason: "no-webgl2", count: 1 },
        { reason: "failure", count: 1 },
      ],
      monitor: {
        last_tick_at: lastSeen,
        last_digest_on: "2026-12-04",
        last_retention_at: lastSeen,
        alerts_enabled: true,
        silenced_until: null,
        host_series: "ok",
        proxy_trusted: true,
      },
      storage: {
        database_bytes: 10_485_760,
        attachment_count: 7,
        attachment_bytes: 1_572_864,
        total_bytes: 12_058_624,
      },
    },
    issue: {
      id: 1,
      fingerprint: "INTERNAL_ERROR|GET|/api/hidrants/:id",
      origin: "server" as const,
      code: "INTERNAL_ERROR",
      method: "GET",
      route: "/api/hidrants/:id",
      message: "boom",
      top_frame: "src/routes/hidrants.ts:10:3",
      count: 3,
      first_seen: lastSeen,
      last_seen: lastSeen,
      status: "open",
      resolved_at: null,
      resolved_by: null,
      last_alert_at: null,
      reopened_at: null,
      reopen_count: 0,
      dismissed_count: 0,
    },
    clientIssue: {
      id: 2,
      fingerprint: "client|error|/mapa|at Mapa (src/features/map/MapView.tsx)",
      origin: "client" as const,
      code: "CLIENT_ERROR",
      method: "PAGE",
      route: "/mapa",
      message: "Cannot read properties of undefined",
      top_frame: "at Mapa (src/features/map/MapView.tsx)",
      count: 2,
      first_seen: lastSeen,
      last_seen: lastSeen,
      status: "open",
      resolved_at: null,
      resolved_by: null,
      last_alert_at: null,
      reopened_at: null,
      reopen_count: 0,
      dismissed_count: 0,
    },
    ignoredIssue: {
      id: 3,
      fingerprint: "CONFLICT|POST|/api/client-errors",
      origin: "server" as const,
      code: "CONFLICT",
      method: "POST",
      route: "/api/client-errors",
      message: null,
      top_frame: null,
      count: 5,
      first_seen: lastSeen,
      last_seen: lastSeen,
      status: "ignored",
      resolved_at: lastSeen,
      resolved_by: "u1",
      last_alert_at: null,
      reopened_at: null,
      reopen_count: 0,
      dismissed_count: 3,
    },
    events: [
      {
        id: "e1",
        issue_id: 1,
        at: lastSeen,
        request_id: "8f3c1a2b-1234",
        user_id: null,
        status_code: 500,
        stack: "Error: boom",
        context: {},
      },
    ],
    access: [
      {
        at: lastSeen,
        kind: "login",
        result: "fail",
        user_id: null,
        username: "278/001",
        ip: "10.0.0.1",
        user_agent: "prova",
        request_id: null,
      },
    ],
  };
});

vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({
    user: {
      id: "u1",
      username: "admin",
      adf_id: null,
      role: "admin",
      permissions: state.permissions,
    },
  }),
}));

vi.mock("./useMonitoring", () => ({
  useMonitoringIssues: () => ({
    data: { issues: [fixtures.issue, fixtures.clientIssue, fixtures.ignoredIssue], open: 2 },
    isPending: false,
    error: null,
  }),
  useIssueEvents: () => ({
    data: { issue: fixtures.issue, events: fixtures.events },
    isPending: false,
    error: null,
  }),
  useMonitoringAccess: () => ({ data: fixtures.access, isPending: false, error: null }),
  useMonitoringOverview: () => ({ data: fixtures.overview, isPending: false, error: null }),
  useIssueStatusMutation: () => ({ mutate: state.setStatus, isPending: false, error: null }),
}));

// El panell viu a Ajustos i no necessita cap proveïdor: tot el que consumeix
// (sessió i dades) arriba pels mòduls mockejats.
function openSection(name: RegExp) {
  fireEvent.click(screen.getByRole("button", { name }));
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  state.permissions = ["view_monitoring"];
  fixtures.overview.monitor.alerts_enabled = true;
  fixtures.overview.monitor.host_series = "ok";
});

describe("MonitoringPanel", () => {
  it("amb el permís veu els tres blocs i pot resoldre un error", () => {
    render(<MonitoringPanel />);

    openSection(/Errors/);
    expect(screen.getByText("GET /api/hidrants/:id")).toBeTruthy();

    // Dues files (backend i navegador): la primera és la del backend.
    fireEvent.click(screen.getAllByRole("button", { name: "Resoldre" })[0]!);
    expect(state.setStatus).toHaveBeenCalledWith({ id: 1, status: "resolved" });
  });

  it("sense `view_monitoring` no pinta res", () => {
    state.permissions = [];
    const { container } = render(<MonitoringPanel />);

    expect(container.innerHTML).toBe("");
  });

  it("els errors del navegador es distingeixen dels del backend", () => {
    render(<MonitoringPanel />);
    openSection(/Errors/);

    expect(screen.getByText("/mapa")).toBeTruthy();
    expect(screen.getByText(/Navegador · CLIENT_ERROR/)).toBeTruthy();
  });

  it("un error ignorat no ofereix «Ignorar» i diu quantes ocurrències han arribat", () => {
    render(<MonitoringPanel />);
    openSection(/Errors/);

    // 5 ocurrències i 3 en el moment d'ignorar: dues de noves.
    expect(screen.getByText("POST /api/client-errors")).toBeTruthy();
    expect(screen.getByText(/2 noves des que es va ignorar/)).toBeTruthy();
    // El botó «Ignorar» només surt a les files que no estan ignorades.
    expect(screen.getAllByRole("button", { name: "Ignorar" })).toHaveLength(2);
  });

  it("«Veure» desplega les ocurrències amb la referència de la petició", () => {
    render(<MonitoringPanel />);
    openSection(/Errors/);

    fireEvent.click(screen.getAllByRole("button", { name: "Veure" })[0]!);

    expect(screen.getByText("8f3c1a2b")).toBeTruthy();
    expect(screen.getByText("Error: boom")).toBeTruthy();
  });

  it("el resum ensenya comptadors, p95 i el rànquing de rutes", () => {
    render(<MonitoringPanel />);
    openSection(/Resum/);

    // «Peticions» és una mètrica i la capçalera de la taula.
    expect(screen.getAllByText("Peticions").length).toBeGreaterThan(0);
    expect(screen.getAllByText("120").length).toBeGreaterThan(0);
    expect(screen.getByText("p95 de lectura")).toBeTruthy();
    expect(screen.getByText("180 ms")).toBeTruthy();
    expect(screen.getByText("GET /api/hidrants")).toBeTruthy();
    // La taxa porta la seva base: les peticions d'API, no tot el tràfic.
    expect(screen.getByText(/118 peticions d'API/)).toBeTruthy();
    // Els adjunts en fitxers: nombre i mida al panell.
    expect(screen.getByText("Fitxers d'adjunts").parentElement?.textContent).toContain("7");
    expect(screen.getByText("Mida dels adjunts").parentElement?.textContent).toContain("1,5 MB");
  });

  it("el resum passa els casos de Leaflet a una ràtio per cada 100 usuaris", () => {
    render(<MonitoringPanel />);
    openSection(/Resum/);

    // 2 casos de Leaflet i 4 usuaris actius: 50 per cada 100 usuaris.
    expect(screen.getByText("50,0 per cada 100 usuaris")).toBeTruthy();
    expect(screen.getByText(/casos de Leaflet al període/)).toBeTruthy();
  });

  it("sense bot, el resum diu que les alertes estan desactivades", () => {
    fixtures.overview.monitor.alerts_enabled = false;

    render(<MonitoringPanel />);
    openSection(/Resum/);

    expect(screen.getByText(/Alertes desactivades/)).toBeTruthy();
  });

  it("amb la sèrie del host aturada, el resum ho diu", () => {
    fixtures.overview.monitor.host_series = "stale";

    render(<MonitoringPanel />);
    openSection(/Resum/);

    expect(screen.getByText(/Sèrie del host aturada/)).toBeTruthy();
  });

  it("sense TRUST_PROXY, el resum avisa que la IP no és la del client", () => {
    fixtures.overview.monitor.proxy_trusted = false;

    render(<MonitoringPanel />);
    openSection(/Resum/);

    expect(screen.getByText(/IP del proxy/)).toBeTruthy();
  });

  it("els accessos es poden filtrar i ensenyen el resultat", () => {
    render(<MonitoringPanel />);
    openSection(/Accessos/);

    // «Fallit» surt al filtre i a la fila de l'accés.
    expect(screen.getAllByText("Fallit").length).toBeGreaterThan(1);
    expect(screen.getByText("278/001 · 10.0.0.1")).toBeTruthy();
  });
});
