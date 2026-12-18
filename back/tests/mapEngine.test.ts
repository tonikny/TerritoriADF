/**
 * `POST /api/map-engine`: el comptador anònim de casos de Leaflet (V4-20).
 *
 * Prova que cada avís queda al buffer en memòria i que l'abocament el suma a
 * `leaflet_daily` per dia i motiu, que el cos és tancat, que el guard d'origen
 * hi val com a la resta de mutacions i que el resum del monitoratge el retorna.
 * També fixa el motiu pel qual no hi ha fre per IP (darrere del proxy tots els
 * navegadors comparteixen adreça) i que el tancament de l'app aboca el buffer.
 */
import type { MonitoringOverview } from "@territoriadf/contracts/monitoring";
import type { FastifyInstance } from "fastify";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { db } from "../src/db/index.js";
import { MonitoringRepository } from "../src/db/repositories/monitoringRepository.js";
import { mapEngineDaily } from "../src/db/schema.js";
import { flushLeafletCases, resetLeafletCases } from "../src/services/engineUsage.js";
import { dayOf } from "../src/services/monitoring/dates.js";
import { createTestApp, loginCookie } from "./helpers/app.js";
import { resetWorld } from "./helpers/db.js";

let app: FastifyInstance;
let adminCookie: string;

beforeAll(async () => {
  app = await createTestApp();
  resetWorld();
  adminCookie = await loginCookie(app, "admin");
});

afterAll(async () => {
  await app.close();
});

beforeEach(() => {
  resetWorld();
  db.delete(mapEngineDaily).run();
  resetLeafletCases();
});

function report(body: unknown, options: { remoteAddress?: string; origin?: string } = {}) {
  return app.inject({
    method: "POST",
    url: "/api/map-engine",
    payload: body as Record<string, unknown>,
    remoteAddress: options.remoteAddress ?? "127.0.0.1",
    headers: { host: "localhost", origin: options.origin ?? "http://localhost" },
  });
}

/** Casos del dia, tal com els llegeix el resum. */
function casesToday() {
  const day = dayOf(new Date().toISOString());
  return MonitoringRepository.engineUsage(day, day);
}

/** Files a la BD sense passar pel repositori (per veure l'abans de l'abocament). */
function rowsInDb(): number {
  return db.select().from(mapEngineDaily).all().length;
}

describe("POST /api/map-engine", () => {
  it("desa el cas i respon 204 sense cos", async () => {
    const response = await report({ reason: "no-webgl2" });

    expect(response.statusCode).toBe(204);
    expect(response.body).toBe("");
    // Res a la BD fins a l'abocament: la petició només toca memòria.
    expect(rowsInDb()).toBe(0);

    flushLeafletCases();

    expect(casesToday()).toEqual([{ reason: "no-webgl2", count: 1 }]);
  });

  it("suma els casos del mateix motiu al mateix dia", async () => {
    await report({ reason: "failure" });
    await report({ reason: "failure" });
    flushLeafletCases();

    expect(casesToday()).toEqual([{ reason: "failure", count: 2 }]);
  });

  it("compta tots els avisos que arriben de la mateixa IP (darrere del proxy)", async () => {
    // Sense `TRUST_PROXY`, tota la instal·lació comparteix la IP del proxy. Un
    // fre per IP descartaria la majoria de mostres; aquesta prova impedeix que
    // hi torni.
    const remoteAddress = "198.51.100.9";
    for (let i = 0; i < 40; i += 1) {
      const response = await report({ reason: "no-webgl2" }, { remoteAddress });
      expect(response.statusCode).toBe(204);
    }

    flushLeafletCases();

    expect(casesToday()).toEqual([{ reason: "no-webgl2", count: 40 }]);
  });

  it("aboca el buffer pendent en tancar l'aplicació", async () => {
    const local = await createTestApp();
    const response = await local.inject({
      method: "POST",
      url: "/api/map-engine",
      payload: { reason: "failure" },
      headers: { host: "localhost", origin: "http://localhost" },
    });
    expect(response.statusCode).toBe(204);
    // Encara no hi és: el buffer només viu en memòria.
    expect(rowsInDb()).toBe(0);

    await local.close();

    expect(casesToday()).toEqual([{ reason: "failure", count: 1 }]);
  });

  it("rebutja un motiu desconegut o absent", async () => {
    expect((await report({ reason: "gust" })).statusCode).toBe(400);
    // El motiu `preference` s'ha retirat del contracte.
    expect((await report({ reason: "preference" })).statusCode).toBe(400);
    expect((await report({})).statusCode).toBe(400);
  });

  it("rebutja una mutació d'un altre origen", async () => {
    const response = await report({ reason: "no-webgl2" }, { origin: "https://altre.example" });

    expect(response.statusCode).toBe(403);
    expect(response.json()).toMatchObject({ code: "ORIGIN_NOT_ALLOWED" });
  });

  it("el resum del monitoratge retorna els casos del període", async () => {
    await report({ reason: "no-webgl2" });
    await report({ reason: "failure" });
    flushLeafletCases();

    const response = await app.inject({
      method: "GET",
      url: "/api/monitoring/overview?days=7",
      headers: { cookie: adminCookie },
    });

    expect(response.statusCode).toBe(200);
    const body = response.json<MonitoringOverview>();
    expect(body.leaflet).toEqual(
      expect.arrayContaining([
        { reason: "failure", count: 1 },
        { reason: "no-webgl2", count: 1 },
      ]),
    );
  });
});
