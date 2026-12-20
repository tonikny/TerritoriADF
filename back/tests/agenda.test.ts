import { and, eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import type { AgendaEvent } from "@territoriadf/contracts/agenda";
import { db } from "../src/db/index.js";
import { agendaEvents, auditLog } from "../src/db/schema.js";
import { createTestApp, loginCookie } from "./helpers/app.js";
import type { ErrorBody } from "./helpers/types.js";
import {
  ADF_278,
  ADF_279,
  COORD_278_ID,
  COORD_279_ID,
  VOL_278_ID,
  createAdf,
  createUser,
  resetWorld,
} from "./helpers/db.js";

let app: FastifyInstance;
let adminCookie: string;
let coord278Cookie: string;
let coord279Cookie: string;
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

function ids(events: AgendaEvent[]): string[] {
  return events.map((event) => event.id).sort();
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
  coord278Cookie = await loginCookie(app, "278/001");
  coord279Cookie = await loginCookie(app, "279/001");
  voluntariCookie = await loginCookie(app, "278/002");
});

afterAll(async () => {
  await app.close();
});

beforeEach(() => {
  resetWorld();
  seedEvent({ id: "priv-278", adf_id: ADF_278 });
  seedEvent({
    id: "shared-278",
    adf_id: ADF_278,
    visibilitat: "TOTES_ADFS",
    inici: "2026-12-10T09:00:00.000Z",
    fi: "2026-12-10T10:00:00.000Z",
    tipus: "assemblea",
  });
  seedEvent({ id: "priv-279", adf_id: ADF_279 });
  seedEvent({
    id: "shared-279",
    adf_id: ADF_279,
    visibilitat: "TOTES_ADFS",
    tipus: "guardia",
  });
  seedEvent({
    id: "outside-278",
    adf_id: ADF_278,
    inici: "2027-02-01T09:00:00.000Z",
    fi: "2027-02-01T10:00:00.000Z",
  });
});

describe("GET /api/agenda", () => {
  it("retorna 401 sense sessió", async () => {
    const response = await app.inject({
      method: "GET",
      url: `/api/agenda?adf=${ADF_278}&des_de=${FROM}&fins_a=${TO}`,
    });
    expect(response.statusCode).toBe(401);
  });

  it("retorna 400 sense ADF", async () => {
    const response = await app.inject({
      method: "GET",
      url: `/api/agenda?des_de=${FROM}&fins_a=${TO}`,
      headers: { cookie: voluntariCookie },
    });
    expect(response.statusCode).toBe(400);
  });

  it("un voluntari veu la seva ADF i les compartides d'altres, dins del rang", async () => {
    const response = await app.inject({
      method: "GET",
      url: `/api/agenda?adf=${ADF_278}&des_de=${FROM}&fins_a=${TO}`,
      headers: { cookie: voluntariCookie },
    });

    expect(response.statusCode).toBe(200);
    expect(ids(response.json<AgendaEvent[]>())).toEqual(["priv-278", "shared-278", "shared-279"]);
  });

  it("filtra per tipus", async () => {
    const response = await app.inject({
      method: "GET",
      url: `/api/agenda?adf=${ADF_278}&des_de=${FROM}&fins_a=${TO}&tipus=assemblea`,
      headers: { cookie: voluntariCookie },
    });

    expect(ids(response.json<AgendaEvent[]>())).toEqual(["shared-278"]);
  });

  it("un usuari d'una altra ADF no pot consultar una ADF aliena", async () => {
    const response = await app.inject({
      method: "GET",
      url: `/api/agenda?adf=${ADF_278}&des_de=${FROM}&fins_a=${TO}`,
      headers: { cookie: coord279Cookie },
    });

    expect(response.statusCode).toBe(403);
  });

  it("retorna 400 si el rang està invertit", async () => {
    const response = await app.inject({
      method: "GET",
      url: `/api/agenda?adf=${ADF_278}&des_de=${TO}&fins_a=${FROM}`,
      headers: { cookie: coord278Cookie },
    });

    expect(response.statusCode).toBe(400);
  });
});

describe("POST /api/agenda", () => {
  it("un voluntari no pot crear esdeveniments", async () => {
    const response = await app.inject({
      method: "POST",
      url: `/api/agenda?adf=${ADF_278}`,
      headers: { cookie: voluntariCookie },
      payload: {
        titol: "Guàrdia",
        tipus: "guardia",
        inici: "2026-12-20T08:00:00.000Z",
        fi: "2026-12-20T14:00:00.000Z",
      },
    });

    expect(response.statusCode).toBe(403);
  });

  it("un coordinador crea un esdeveniment a la seva ADF i queda auditada", async () => {
    const response = await app.inject({
      method: "POST",
      url: `/api/agenda?adf=${ADF_278}`,
      headers: { cookie: coord278Cookie },
      payload: {
        titol: "Formació d'hidrants",
        tipus: "formacio",
        inici: "2026-12-20T08:00:00.000Z",
        fi: "2026-12-20T14:00:00.000Z",
        lloc: "Local de l'ADF",
        recordatori_minuts: 60,
      },
    });

    expect(response.statusCode).toBe(201);
    const body = response.json<AgendaEvent>();
    expect(body.adf_id).toBe(ADF_278);
    expect(body.visibilitat).toBe("ADF_PRIVADA");
    expect(body.recordatori_minuts).toBe(60);
    expect(body.creat_per).toBeTruthy();

    const auditRows = db
      .select()
      .from(auditLog)
      .where(and(eq(auditLog.entity, "agenda"), eq(auditLog.entity_id, body.id)))
      .all();
    expect(auditRows).toHaveLength(1);
    expect(auditRows[0]?.action).toBe("agenda.create");
    expect(auditRows[0]?.adf_id).toBe(ADF_278);
  });

  it("un coordinador no pot crear a una altra ADF", async () => {
    const response = await app.inject({
      method: "POST",
      url: `/api/agenda?adf=${ADF_279}`,
      headers: { cookie: coord278Cookie },
      payload: {
        titol: "Fora d'abast",
        tipus: "altre",
        inici: "2026-12-20T08:00:00.000Z",
        fi: "2026-12-20T14:00:00.000Z",
      },
    });

    expect(response.statusCode).toBe(403);
  });

  it("retorna 400 si la fi és anterior a l'inici", async () => {
    const response = await app.inject({
      method: "POST",
      url: `/api/agenda?adf=${ADF_278}`,
      headers: { cookie: coord278Cookie },
      payload: {
        titol: "Rang dolent",
        tipus: "altre",
        inici: "2026-12-20T14:00:00.000Z",
        fi: "2026-12-20T08:00:00.000Z",
      },
    });

    expect(response.statusCode).toBe(400);
  });

  it("l'admin pot crear a qualsevol ADF", async () => {
    const response = await app.inject({
      method: "POST",
      url: `/api/agenda?adf=${ADF_279}`,
      headers: { cookie: adminCookie },
      payload: {
        titol: "Trobada comarcal",
        tipus: "assemblea",
        inici: "2026-12-20T08:00:00.000Z",
        fi: "2026-12-20T14:00:00.000Z",
        visibilitat: "TOTES_ADFS",
      },
    });

    expect(response.statusCode).toBe(201);
    expect(response.json<AgendaEvent>().adf_id).toBe(ADF_279);
  });
});

describe("PATCH i DELETE /api/agenda/:id", () => {
  it("un coordinador d'una altra ADF no pot editar una privada (404)", async () => {
    const response = await app.inject({
      method: "PATCH",
      url: "/api/agenda/priv-278",
      headers: { cookie: coord279Cookie },
      payload: { titol: "Canvi", adf_id: ADF_279 },
    });

    expect(response.statusCode).toBe(404);
    expect(response.json<ErrorBody>().code).toBe("AGENDA_NOT_FOUND");
  });

  it("un coordinador d'una altra ADF no pot editar una compartida (403)", async () => {
    const response = await app.inject({
      method: "PATCH",
      url: "/api/agenda/shared-278",
      headers: { cookie: coord279Cookie },
      payload: { titol: "Canvi", adf_id: ADF_279 },
    });

    expect(response.statusCode).toBe(403);
    expect(response.json<ErrorBody>().code).toBe("AGENDA_FORBIDDEN");
  });

  it("el coordinador de l'ADF edita i queda auditada la diferència", async () => {
    const response = await app.inject({
      method: "PATCH",
      url: "/api/agenda/priv-278",
      headers: { cookie: coord278Cookie },
      payload: { titol: "Formació nova", fi: "2026-12-16T13:00:00.000Z" },
    });

    expect(response.statusCode).toBe(200);
    const body = response.json<AgendaEvent>();
    expect(body.titol).toBe("Formació nova");
    expect(body.fi).toBe("2026-12-16T13:00:00.000Z");

    const rows = db
      .select()
      .from(auditLog)
      .where(and(eq(auditLog.entity, "agenda"), eq(auditLog.action, "agenda.update")))
      .all();
    expect(rows).toHaveLength(1);
    expect(rows[0]?.details?.changes.map((c) => c.field).sort()).toEqual(["fi", "titol"]);
  });

  it("refusa una edició que deixaria la fi abans de l'inici", async () => {
    const response = await app.inject({
      method: "PATCH",
      url: "/api/agenda/priv-278",
      headers: { cookie: coord278Cookie },
      payload: { fi: "2026-12-16T08:00:00.000Z" },
    });

    expect(response.statusCode).toBe(400);
  });

  it("el coordinador esborra un esdeveniment seu i queda auditat", async () => {
    const response = await app.inject({
      method: "DELETE",
      url: `/api/agenda/priv-278?adf=${ADF_278}`,
      headers: { cookie: coord278Cookie },
    });

    expect(response.statusCode).toBe(204);
    const row = db.select().from(agendaEvents).where(eq(agendaEvents.id, "priv-278")).get();
    expect(row).toBeUndefined();
    const auditRows = db
      .select()
      .from(auditLog)
      .where(and(eq(auditLog.entity, "agenda"), eq(auditLog.action, "agenda.delete")))
      .all();
    expect(auditRows).toHaveLength(1);
  });

  it("canviar l'inici torna a armar el recordatori ja enviat", async () => {
    db.update(agendaEvents)
      .set({ recordatori_minuts: 60, recordatori_enviat_at: "2026-12-16T08:00:00.000Z" })
      .where(eq(agendaEvents.id, "priv-278"))
      .run();

    const response = await app.inject({
      method: "PATCH",
      url: "/api/agenda/priv-278",
      headers: { cookie: coord278Cookie },
      payload: { inici: "2026-12-16T09:30:00.000Z" },
    });

    expect(response.statusCode).toBe(200);
    const row = db.select().from(agendaEvents).where(eq(agendaEvents.id, "priv-278")).get();
    expect(row?.recordatori_minuts).toBe(60);
    expect(row?.recordatori_enviat_at).toBeNull();
  });

  it("l'admin pot esborrar un esdeveniment d'una altra ADF", async () => {
    const response = await app.inject({
      method: "DELETE",
      url: "/api/agenda/shared-279",
      headers: { cookie: adminCookie },
    });

    expect(response.statusCode).toBe(204);
  });
});

describe("agenda de federació", () => {
  it("els esdeveniments FEDERACIO es veuen a totes les ADFs de la federació i no fora", async () => {
    const federationId = await createFederation([ADF_278, ADF_279]);
    seedEvent({
      id: "fed-278",
      adf_id: ADF_278,
      federation_id: federationId,
      visibilitat: "FEDERACIO",
    });
    createAdf(280);
    const otherFederationId = await createFederation([280]);
    seedEvent({
      id: "fed-280",
      adf_id: 280,
      federation_id: otherFederationId,
      visibilitat: "FEDERACIO",
    });

    const own = await app.inject({
      method: "GET",
      url: `/api/agenda?adf=${ADF_278}&des_de=${FROM}&fins_a=${TO}`,
      headers: { cookie: voluntariCookie },
    });
    expect(own.statusCode).toBe(200);
    expect(ids(own.json<AgendaEvent[]>())).toContain("fed-278");
    expect(ids(own.json<AgendaEvent[]>())).not.toContain("fed-280");

    const peer = await app.inject({
      method: "GET",
      url: `/api/agenda?adf=${ADF_279}&des_de=${FROM}&fins_a=${TO}`,
      headers: { cookie: coord279Cookie },
    });
    expect(peer.statusCode).toBe(200);
    expect(ids(peer.json<AgendaEvent[]>())).toContain("fed-278");
    expect(ids(peer.json<AgendaEvent[]>())).not.toContain("fed-280");

    const outside = await app.inject({
      method: "GET",
      url: `/api/agenda?adf=280&des_de=${FROM}&fins_a=${TO}`,
      headers: { cookie: adminCookie },
    });
    expect(outside.statusCode).toBe(200);
    expect(ids(outside.json<AgendaEvent[]>())).toEqual(["fed-280", "shared-278", "shared-279"]);
  });

  it("un voluntari amb rol de federació crea esdeveniments de federació i no privats", async () => {
    const federationId = await createFederation([ADF_278, ADF_279]);
    await addFederationMember(federationId, VOL_278_ID);

    const created = await app.inject({
      method: "POST",
      url: `/api/agenda?adf=${ADF_278}`,
      headers: { cookie: voluntariCookie },
      payload: {
        titol: "Trobada comarcal",
        tipus: "assemblea",
        inici: "2026-12-20T09:00:00.000Z",
        fi: "2026-12-20T11:00:00.000Z",
        visibilitat: "FEDERACIO",
      },
    });
    expect(created.statusCode).toBe(201);
    const body = created.json<AgendaEvent>();
    expect(body).toMatchObject({
      adf_id: ADF_278,
      federation_id: federationId,
      visibilitat: "FEDERACIO",
    });

    const peerList = await app.inject({
      method: "GET",
      url: `/api/agenda?adf=${ADF_279}&des_de=${FROM}&fins_a=${TO}`,
      headers: { cookie: coord279Cookie },
    });
    expect(ids(peerList.json<AgendaEvent[]>())).toContain(body.id);

    const privateAttempt = await app.inject({
      method: "POST",
      url: `/api/agenda?adf=${ADF_278}`,
      headers: { cookie: voluntariCookie },
      payload: {
        titol: "No permesa",
        tipus: "altre",
        inici: "2026-12-20T09:00:00.000Z",
        fi: "2026-12-20T11:00:00.000Z",
      },
    });
    expect(privateAttempt.statusCode).toBe(403);

    const editPrivate = await app.inject({
      method: "PATCH",
      url: `/api/agenda/priv-278?adf=${ADF_278}`,
      headers: { cookie: voluntariCookie },
      payload: { titol: "No permesa" },
    });
    expect(editPrivate.statusCode).toBe(403);
  });

  it("un coordinador sense rol de federació no gestiona esdeveniments de federació; el rol de l'ADF veïna sí", async () => {
    const federationId = await createFederation([ADF_278, ADF_279]);
    await addFederationMember(federationId, COORD_278_ID);
    const created = await app.inject({
      method: "POST",
      url: `/api/agenda?adf=${ADF_278}`,
      headers: { cookie: coord278Cookie },
      payload: {
        titol: "Assemblea de federació",
        tipus: "assemblea",
        inici: "2026-12-20T09:00:00.000Z",
        fi: "2026-12-20T11:00:00.000Z",
        visibilitat: "FEDERACIO",
      },
    });
    expect(created.statusCode).toBe(201);
    const event = created.json<AgendaEvent>();

    const patchForbidden = await app.inject({
      method: "PATCH",
      url: `/api/agenda/${event.id}?adf=${ADF_279}`,
      headers: { cookie: coord279Cookie },
      payload: { titol: "Canvi" },
    });
    expect(patchForbidden.statusCode).toBe(403);
    expect(patchForbidden.json<ErrorBody>().code).toBe("AGENDA_FORBIDDEN");

    const deleteForbidden = await app.inject({
      method: "DELETE",
      url: `/api/agenda/${event.id}?adf=${ADF_279}`,
      headers: { cookie: coord279Cookie },
    });
    expect(deleteForbidden.statusCode).toBe(403);

    createAdf(280);
    createUser({ id: "user-coord-280", username: "280/001", role: "coordinador", adfId: 280 });
    const coord280Cookie = await loginCookie(app, "280/001");
    const patchOutside = await app.inject({
      method: "PATCH",
      url: `/api/agenda/${event.id}?adf=280`,
      headers: { cookie: coord280Cookie },
      payload: { titol: "Canvi" },
    });
    expect(patchOutside.statusCode).toBe(404);
    expect(patchOutside.json<ErrorBody>().code).toBe("AGENDA_NOT_FOUND");

    await addFederationMember(federationId, COORD_279_ID);
    const patchPeer = await app.inject({
      method: "PATCH",
      url: `/api/agenda/${event.id}?adf=${ADF_279}`,
      headers: { cookie: coord279Cookie },
      payload: { titol: "Assemblea actualitzada" },
    });
    expect(patchPeer.statusCode).toBe(200);
    expect(patchPeer.json<AgendaEvent>().titol).toBe("Assemblea actualitzada");

    const deletePeer = await app.inject({
      method: "DELETE",
      url: `/api/agenda/${event.id}?adf=${ADF_279}`,
      headers: { cookie: coord279Cookie },
    });
    expect(deletePeer.statusCode).toBe(204);
  });

  it("treure la visibilitat FEDERACIO només ho pot fer l'ADF creadora amb manage_agenda o l'admin", async () => {
    const federationId = await createFederation([ADF_278, ADF_279]);
    await addFederationMember(federationId, VOL_278_ID);
    await addFederationMember(federationId, COORD_278_ID);
    seedEvent({
      id: "fed-278",
      adf_id: ADF_278,
      federation_id: federationId,
      visibilitat: "FEDERACIO",
    });

    const volunteer = await app.inject({
      method: "PATCH",
      url: `/api/agenda/fed-278?adf=${ADF_278}`,
      headers: { cookie: voluntariCookie },
      payload: { visibilitat: "ADF_PRIVADA" },
    });
    expect(volunteer.statusCode).toBe(403);
    expect(volunteer.json<ErrorBody>().code).toBe("AGENDA_FORBIDDEN");

    const coordinator = await app.inject({
      method: "PATCH",
      url: `/api/agenda/fed-278?adf=${ADF_278}`,
      headers: { cookie: coord278Cookie },
      payload: { visibilitat: "ADF_PRIVADA" },
    });
    expect(coordinator.statusCode).toBe(200);
    expect(coordinator.json<AgendaEvent>()).toMatchObject({
      visibilitat: "ADF_PRIVADA",
      federation_id: null,
    });
  });

  it("rebutja crear esdeveniments de federació en una ADF sense federació", async () => {
    const response = await app.inject({
      method: "POST",
      url: `/api/agenda?adf=${ADF_278}`,
      headers: { cookie: adminCookie },
      payload: {
        titol: "Sense federació",
        tipus: "assemblea",
        inici: "2026-12-20T09:00:00.000Z",
        fi: "2026-12-20T11:00:00.000Z",
        visibilitat: "FEDERACIO",
      },
    });
    expect(response.statusCode).toBe(400);
    expect(response.json<ErrorBody>().code).toBe("AGENDA_FEDERATION_REQUIRED");
  });

  it("canviar la visibilitat a FEDERACIO demana el permís i assigna la federació", async () => {
    const federationId = await createFederation([ADF_278, ADF_279]);

    const forbidden = await app.inject({
      method: "PATCH",
      url: `/api/agenda/priv-278?adf=${ADF_278}`,
      headers: { cookie: coord278Cookie },
      payload: { visibilitat: "FEDERACIO" },
    });
    expect(forbidden.statusCode).toBe(403);

    const toFederation = await app.inject({
      method: "PATCH",
      url: `/api/agenda/priv-278?adf=${ADF_278}`,
      headers: { cookie: adminCookie },
      payload: { visibilitat: "FEDERACIO" },
    });
    expect(toFederation.statusCode).toBe(200);
    expect(toFederation.json<AgendaEvent>()).toMatchObject({
      visibilitat: "FEDERACIO",
      federation_id: federationId,
    });

    const backToShared = await app.inject({
      method: "PATCH",
      url: `/api/agenda/priv-278?adf=${ADF_278}`,
      headers: { cookie: adminCookie },
      payload: { visibilitat: "TOTES_ADFS" },
    });
    expect(backToShared.statusCode).toBe(200);
    expect(backToShared.json<AgendaEvent>()).toMatchObject({
      visibilitat: "TOTES_ADFS",
      federation_id: null,
    });
  });
});
