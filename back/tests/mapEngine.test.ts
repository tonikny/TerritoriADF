/**
 * `POST /api/map-engine`: el comptador anònim del motor de mapa (V4-20).
 *
 * Prova que cada avís queda al buffer en memòria i que l'abocament el suma a
 * `map_engine_daily` per dia, motor i motiu, que el cos és tancat, que el guard
 * d'origen hi val com a la resta de mutacions i que el resum del monitoratge el
 * retorna. També fixa el motiu pel qual no hi ha fre per IP: darrere del proxy
 * tots els navegadors comparteixen adreça i un fre baix perdria les mostres.
 */
import type { MonitoringOverview } from "@territoriadf/contracts/monitoring";
import type { FastifyInstance } from "fastify";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { db } from "../src/db/index.js";
import { MonitoringRepository } from "../src/db/repositories/monitoringRepository.js";
import { mapEngineDaily } from "../src/db/schema.js";
import {
  engineUsagePending,
  flushEngineUsage,
  resetEngineUsage,
} from "../src/services/engineUsage.js";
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
  resetEngineUsage();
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

describe("POST /api/map-engine", () => {
  it("desa la resolució i respon 204 sense cos", async () => {
    const response = await report({ engine: "leaflet", reason: "no-webgl2" });

    expect(response.statusCode).toBe(204);
    expect(response.body).toBe("");
    // Res a la BD fins a l'abocament: la petició només toca memòria.
    expect(mapEngineDailyCount()).toBe(0);

    flushEngineUsage();

    expect(MonitoringRepository.listEngineUsage(dayOf(new Date().toISOString()))).toEqual([
      { engine: "leaflet", reason: "no-webgl2", count: 1 },
    ]);
  });

  it("suma les resolucions de la mateixa combinació al mateix dia", async () => {
    await report({ engine: "maplibre", reason: "webgl2" });
    await report({ engine: "maplibre", reason: "webgl2" });
    flushEngineUsage();

    expect(MonitoringRepository.listEngineUsage(dayOf(new Date().toISOString()))).toEqual([
      { engine: "maplibre", reason: "webgl2", count: 2 },
    ]);
  });

  it("compta tots els avisos que arriben de la mateixa IP (darrere del proxy)", async () => {
    // Sense `TRUST_PROXY`, tota la instal·lació comparteix la IP del proxy. Abans
    // hi havia un fre de 30/min que en descartava la majoria; ara no n'hi ha i
    // aquesta prova impedeix que hi torni.
    const remoteAddress = "198.51.100.9";
    for (let i = 0; i < 40; i += 1) {
      const response = await report({ engine: "leaflet", reason: "webgl2" }, { remoteAddress });
      expect(response.statusCode).toBe(204);
    }

    expect(engineUsagePending()).toHaveLength(1);
    flushEngineUsage();

    expect(MonitoringRepository.listEngineUsage(dayOf(new Date().toISOString()))[0]?.count).toBe(
      40,
    );
  });

  it("rebutja un motor o un motiu que no existeixen", async () => {
    expect((await report({ engine: "openlayers", reason: "webgl2" })).statusCode).toBe(400);
    expect((await report({ engine: "leaflet", reason: "gust" })).statusCode).toBe(400);
  });

  it("rebutja una mutació d'un altre origen", async () => {
    const response = await report(
      { engine: "leaflet", reason: "webgl2" },
      { origin: "https://altre.example" },
    );

    expect(response.statusCode).toBe(403);
    expect(response.json()).toMatchObject({ code: "ORIGIN_NOT_ALLOWED" });
  });

  it("aboca el buffer pendent en tancar l'aplicació", async () => {
    const local = await createTestApp();
    const response = await local.inject({
      method: "POST",
      url: "/api/map-engine",
      payload: { engine: "leaflet", reason: "failure" },
      headers: { host: "localhost", origin: "http://localhost" },
    });
    expect(response.statusCode).toBe(204);
    // Encara no hi és: el buffer només viu en memòria.
    expect(mapEngineDailyCount()).toBe(0);

    await local.close();

    expect(MonitoringRepository.listEngineUsage(dayOf(new Date().toISOString()))).toEqual([
      { engine: "leaflet", reason: "failure", count: 1 },
    ]);
  });

  it("el resum del monitoratge retorna l'ús dels motors del període", async () => {
    await report({ engine: "maplibre", reason: "webgl2" });
    await report({ engine: "leaflet", reason: "failure" });
    flushEngineUsage();

    const response = await app.inject({
      method: "GET",
      url: "/api/monitoring/overview?days=7",
      headers: { cookie: adminCookie },
    });

    expect(response.statusCode).toBe(200);
    const body = response.json<MonitoringOverview>();
    expect(body.engines).toEqual(
      expect.arrayContaining([
        { engine: "leaflet", reason: "failure", count: 1 },
        { engine: "maplibre", reason: "webgl2", count: 1 },
      ]),
    );
  });
});

/** Files a la BD, sense passar pel repositori (per veure l'abans de l'abocament). */
function mapEngineDailyCount(): number {
  return db.select().from(mapEngineDaily).all().length;
}
