import type { FastifyInstance } from "fastify";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import type { AgendaEvent, AgendaSummary, AgendaTask } from "@territoriadf/contracts/agenda";
import { db } from "../src/db/index.js";
import { agendaEvents, agendaTasks } from "../src/db/schema.js";
import { createTestApp, loginCookie } from "./helpers/app.js";
import { ADF_278, ADF_279, VOL_278_ID, resetWorld } from "./helpers/db.js";

let app: FastifyInstance;
let adminCookie: string;
let voluntariCookie: string;

const FROM = "2026-12-01T00:00:00.000Z";
const TO = "2026-12-31T23:59:59.999Z";

function seedEvent(overrides: Partial<AgendaEvent> & { id: string; adf_id: number }): void {
  db.insert(agendaEvents)
    .values({
      federation_id: null,
      titol: `Esdeveniment ${overrides.id}`,
      descripcio: null,
      tipus: "formacio",
      inici: "2026-12-16T09:00:00.000Z",
      fi: "2026-12-16T12:00:00.000Z",
      tot_el_dia: false,
      lloc: null,
      visibilitat: "ADF_PRIVADA",
      creat_per: null,
      creat_at: "2026-12-01T00:00:00.000Z",
      actualitzat_at: "2026-12-01T00:00:00.000Z",
      ...overrides,
    })
    .run();
}

function seedTask(overrides: Partial<AgendaTask> & { id: string; adf_id: number }): void {
  db.insert(agendaTasks)
    .values({
      titol: `Tasca ${overrides.id}`,
      descripcio: null,
      data: null,
      feta: false,
      feta_at: null,
      creat_per: null,
      creat_at: "2026-12-01T00:00:00.000Z",
      actualitzat_at: "2026-12-01T00:00:00.000Z",
      ...overrides,
    })
    .run();
}

async function createFederation(adfIds: number[]): Promise<number> {
  const response = await app.inject({
    method: "POST",
    url: "/api/federations",
    headers: { cookie: adminCookie },
    payload: { nom: "Comarcal", adf_ids: adfIds },
  });
  expect(response.statusCode).toBe(201);
  return response.json<{ id: number }>().id;
}

async function addFederationMember(federationId: number, userId: string): Promise<void> {
  const response = await app.inject({
    method: "POST",
    url: `/api/federations/${federationId}/members`,
    headers: { cookie: adminCookie },
    payload: { user_id: userId },
  });
  expect(response.statusCode).toBe(201);
}

beforeAll(async () => {
  app = await createTestApp();
  resetWorld();
  adminCookie = await loginCookie(app, "admin");
  voluntariCookie = await loginCookie(app, "278/002");
});

afterAll(async () => {
  await app.close();
});

beforeEach(() => {
  resetWorld();
  seedEvent({ id: "priv-278", adf_id: ADF_278 });
  seedEvent({ id: "shared-278", adf_id: ADF_278, visibilitat: "TOTES_ADFS" });
  seedEvent({ id: "priv-279", adf_id: ADF_279 });
  seedEvent({ id: "shared-279", adf_id: ADF_279, visibilitat: "TOTES_ADFS" });
  seedEvent({
    id: "outside-278",
    adf_id: ADF_278,
    inici: "2027-02-01T09:00:00.000Z",
    fi: "2027-02-01T10:00:00.000Z",
  });
  seedTask({ id: "pend-278", adf_id: ADF_278 });
  seedTask({ id: "pend-278-2", adf_id: ADF_278, data: "2026-12-20" });
  seedTask({ id: "done-278", adf_id: ADF_278, feta: true, feta_at: "2026-12-10T10:00:00.000Z" });
  seedTask({ id: "pend-279", adf_id: ADF_279 });
});

describe("GET /api/agenda/resum", () => {
  it("retorna 401 sense sessió", async () => {
    const response = await app.inject({
      method: "GET",
      url: `/api/agenda/resum?adf=${ADF_278}&des_de=${FROM}&fins_a=${TO}`,
    });
    expect(response.statusCode).toBe(401);
  });

  it("retorna 400 sense ADF o amb el rang invertit", async () => {
    const noAdf = await app.inject({
      method: "GET",
      url: `/api/agenda/resum?des_de=${FROM}&fins_a=${TO}`,
      headers: { cookie: voluntariCookie },
    });
    expect(noAdf.statusCode).toBe(400);

    const reversed = await app.inject({
      method: "GET",
      url: `/api/agenda/resum?adf=${ADF_278}&des_de=${TO}&fins_a=${FROM}`,
      headers: { cookie: voluntariCookie },
    });
    expect(reversed.statusCode).toBe(400);
  });

  it("compta els esdeveniments visibles del rang i només les tasques pendents de l'ADF", async () => {
    const response = await app.inject({
      method: "GET",
      url: `/api/agenda/resum?adf=${ADF_278}&des_de=${FROM}&fins_a=${TO}`,
      headers: { cookie: voluntariCookie },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json<AgendaSummary>()).toEqual({
      upcoming_events: 3,
      pending_tasks: 2,
    });
  });

  it("l'admin rep els mateixos comptadors de l'ADF demanada", async () => {
    const response = await app.inject({
      method: "GET",
      url: `/api/agenda/resum?adf=${ADF_278}&des_de=${FROM}&fins_a=${TO}`,
      headers: { cookie: adminCookie },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json<AgendaSummary>()).toEqual({
      upcoming_events: 3,
      pending_tasks: 2,
    });
  });

  it("el rol de federació en una altra ADF només compta esdeveniments compartits i cap tasca", async () => {
    const federationId = await createFederation([ADF_278, ADF_279]);
    await addFederationMember(federationId, VOL_278_ID);

    const response = await app.inject({
      method: "GET",
      url: `/api/agenda/resum?adf=${ADF_279}&des_de=${FROM}&fins_a=${TO}`,
      headers: { cookie: voluntariCookie },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json<AgendaSummary>()).toEqual({
      upcoming_events: 2,
      pending_tasks: 0,
    });
  });
});
