import { and, eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import type { AgendaEvent } from "@territoriadf/contracts/agenda";
import { db } from "../src/db/index.js";
import { agendaEvents, auditLog } from "../src/db/schema.js";
import { createTestApp, loginCookie } from "./helpers/app.js";
import type { ErrorBody } from "./helpers/types.js";
import { ADF_278, ADF_279, resetWorld } from "./helpers/db.js";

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
