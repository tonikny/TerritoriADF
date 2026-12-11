import type { FastifyInstance } from "fastify";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import type { AuditChange } from "@territoriadf/contracts/audit";
import type { HidrantUiFields } from "@territoriadf/contracts/hidrants";

import { createTestApp, loginCookie } from "./helpers/app.js";
import { ADF_278, createHydrant, FULL_OSM_TAGS, resetWorld } from "./helpers/db.js";

/**
 * Historial de revisions d'un hidrant (ADR 0032): qui, quan i què ha canviat,
 * amb l'estat abans i després. El nom de l'usuari es desa amb la fila i la
 * lectura queda dins l'ADF del hidrant.
 */

let app: FastifyInstance;
let coordCookie: string;
let coord279Cookie: string;

const UI_FIELDS: HidrantUiFields = {
  position: "lane",
  type: "pillar",
  couplings: "2",
  diameters: "70",
  pressure: "3",
  street: "Carrer Vell",
  num: "5",
  barri: "Centre",
  surveyDate: "2026-01-15",
  estat: "Operatiu",
};

interface HistoryItem {
  at: string;
  action: string;
  actor_id: string;
  actor_name: string | null;
  details: { changes: AuditChange[] } | null;
}

function changesOf(item: HistoryItem | undefined): AuditChange[] {
  return item?.details?.changes ?? [];
}

async function historyOf(id: string, cookie: string, adf = ADF_278) {
  const response = await app.inject({
    method: "GET",
    url: `/api/hidrants/${id}/history?adf=${adf}`,
    headers: { cookie },
  });
  expect(response.statusCode).toBe(200);
  return response.json<{ items: HistoryItem[] }>().items;
}

beforeAll(async () => {
  app = await createTestApp();
});

afterAll(async () => {
  await app.close();
});

beforeEach(async () => {
  resetWorld();
  coordCookie = await loginCookie(app, "278/001");
  coord279Cookie = await loginCookie(app, "279/001");
});

describe("historial de revisions d'un hidrant", () => {
  it("desa l'usuari, la data i l'estat abans i després", async () => {
    createHydrant({ id: "h1", osm_tags: FULL_OSM_TAGS, adf_id: ADF_278 });

    const updated = await app.inject({
      method: "PUT",
      url: "/api/hidrants/h1?adf=278",
      headers: { cookie: coordCookie },
      payload: { ui_fields: { ...UI_FIELDS, estat: "Fora de servei" } },
    });
    expect(updated.statusCode).toBe(200);

    const items = await historyOf("h1", coordCookie);
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      action: "hidrant.update",
      actor_id: "user-coord-278",
      actor_name: "278/001",
    });
    expect(new Date(items[0]?.at ?? "").toString()).not.toBe("Invalid Date");

    expect(changesOf(items[0])).toEqual(
      expect.arrayContaining([
        { field: "estat", from: "Operatiu", to: "Fora de servei" },
        { field: "sync_status", from: "SYNCED", to: "PENDING_UPDATE" },
      ]),
    );
  });

  it("la creació deixa el canvi des de res", async () => {
    const created = await app.inject({
      method: "POST",
      url: "/api/hidrants?adf=278",
      headers: { cookie: coordCookie },
      payload: { lat: 41.6, lon: 1.6 },
    });
    expect(created.statusCode).toBe(201);
    const id = created.json<{ id: string }>().id;

    const items = await historyOf(id, coordCookie);
    expect(changesOf(items[0])).toEqual(
      expect.arrayContaining([{ field: "sync_status", from: null, to: "PENDING_CREATE" }]),
    );
    expect(items[0]?.actor_name).toBe("278/001");
  });

  it("talla les observacions llargues a 200 caràcters", async () => {
    createHydrant({ id: "h1", osm_tags: FULL_OSM_TAGS, adf_id: ADF_278 });

    await app.inject({
      method: "PUT",
      url: "/api/hidrants/h1?adf=278",
      headers: { cookie: coordCookie },
      payload: { service_tags: { observacions: "a".repeat(300) } },
    });

    const items = await historyOf("h1", coordCookie);
    const change = changesOf(items[0]).find((item) => item.field === "observacions");

    expect(change?.to).toHaveLength(200);
    expect(change?.to?.endsWith("\u2026")).toBe(true);
  });

  it("només surt amb sessió i dins l'ADF del hidrant", async () => {
    createHydrant({ id: "h1", osm_tags: FULL_OSM_TAGS, adf_id: ADF_278 });

    const anonymous = await app.inject({ method: "GET", url: "/api/hidrants/h1/history?adf=278" });
    expect(anonymous.statusCode).toBe(401);

    // Una altra ADF no pot llegir el rastre encara que encerti l'id.
    expect(await historyOf("h1", coord279Cookie, 279)).toEqual([]);
  });

  it("l'historial sobreviu a l'esborrament del hidrant", async () => {
    // PENDING_CREATE s'esborra de debò de la taula; el registre ha de quedar.
    createHydrant({ id: "h1", osm_tags: FULL_OSM_TAGS, sync_status: "PENDING_CREATE" });

    const removed = await app.inject({
      method: "DELETE",
      url: "/api/hidrants/h1?adf=278",
      headers: { cookie: coordCookie },
    });
    expect(removed.statusCode).toBe(200);

    const items = await historyOf("h1", coordCookie);
    expect(items).toHaveLength(1);
    expect(items[0]?.action).toBe("hidrant.delete");
    expect(changesOf(items[0])).toEqual([
      { field: "sync_status", from: "PENDING_CREATE", to: null },
    ]);
  });
});
