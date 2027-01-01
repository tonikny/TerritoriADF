import { and, eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import type { AgendaEvent } from "@territoriadf/contracts/agenda";
import { db } from "../src/db/index.js";
import { agendaEvents, auditLog } from "../src/db/schema.js";
import { createTestApp, loginCookie } from "./helpers/app.js";
import type { ErrorBody } from "./helpers/types.js";
import { ADF_278, ADF_279, COORD_278_ID, VOL_278_ID, resetWorld } from "./helpers/db.js";

let app: FastifyInstance;
let adminCookie: string;
let coord278Cookie: string;
let voluntariCookie: string;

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
      recordatori_minuts: null,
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

async function toggleAssistencia(
  eventId: string,
  cookie: string,
  assistent: boolean,
): Promise<{ statusCode: number; body: AgendaEvent | ErrorBody }> {
  const response = await app.inject({
    method: "PATCH",
    url: `/api/agenda/${eventId}/assistencia`,
    headers: { cookie },
    payload: { assistent },
  });
  return { statusCode: response.statusCode, body: response.json() };
}

beforeAll(async () => {
  app = await createTestApp();
  resetWorld();
  adminCookie = await loginCookie(app, "admin");
  coord278Cookie = await loginCookie(app, "278/001");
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
});

describe("PATCH /api/agenda/:id/assistencia", () => {
  it("retorna 401 sense sessió i 400 amb un cos invàlid", async () => {
    const anon = await app.inject({
      method: "PATCH",
      url: "/api/agenda/priv-278/assistencia",
      payload: { assistent: true },
    });
    const invalid = await app.inject({
      method: "PATCH",
      url: "/api/agenda/priv-278/assistencia",
      headers: { cookie: voluntariCookie },
      payload: {},
    });

    expect(anon.statusCode).toBe(401);
    expect(invalid.statusCode).toBe(400);
  });

  it("un voluntari s'afegeix i es treu d'un esdeveniment propi amb auditoria i assistents a la llista", async () => {
    const join = await toggleAssistencia("priv-278", voluntariCookie, true);
    expect(join.statusCode).toBe(200);
    expect((join.body as AgendaEvent).assistents).toEqual([
      { id: VOL_278_ID, username: "278/002" },
    ]);

    const joinAudit = db
      .select()
      .from(auditLog)
      .where(and(eq(auditLog.action, "agenda.join"), eq(auditLog.entity_id, "priv-278")))
      .all();
    expect(joinAudit).toHaveLength(1);
    expect(joinAudit[0]?.adf_id).toBe(ADF_278);

    // Repetir l'alta no duplica l'assistència ni l'auditoria.
    const repeat = await toggleAssistencia("priv-278", voluntariCookie, true);
    expect(repeat.statusCode).toBe(200);
    expect((repeat.body as AgendaEvent).assistents).toHaveLength(1);
    expect(db.select().from(auditLog).where(eq(auditLog.action, "agenda.join")).all()).toHaveLength(
      1,
    );

    const list = await app.inject({
      method: "GET",
      url: `/api/agenda?adf=${ADF_278}&des_de=2026-12-01T00:00:00.000Z&fins_a=2026-12-31T23:59:59.999Z`,
      headers: { cookie: coord278Cookie },
    });
    expect(list.statusCode).toBe(200);
    const listed = list.json<AgendaEvent[]>().find((event) => event.id === "priv-278");
    expect(listed?.assistents).toEqual([{ id: VOL_278_ID, username: "278/002" }]);

    const leave = await toggleAssistencia("priv-278", voluntariCookie, false);
    expect(leave.statusCode).toBe(200);
    expect((leave.body as AgendaEvent).assistents).toEqual([]);
    expect(
      db.select().from(auditLog).where(eq(auditLog.action, "agenda.leave")).all(),
    ).toHaveLength(1);
  });

  it("un voluntari no es pot afegir a un esdeveniment privat d'una altra ADF (404)", async () => {
    const response = await toggleAssistencia("priv-279", voluntariCookie, true);

    expect(response.statusCode).toBe(404);
    expect((response.body as ErrorBody).code).toBe("AGENDA_NOT_FOUND");
  });

  it("un voluntari es pot afegir a un esdeveniment compartit d'una altra ADF", async () => {
    const response = await toggleAssistencia("shared-279", voluntariCookie, true);

    expect(response.statusCode).toBe(200);
    expect((response.body as AgendaEvent).assistents).toEqual([
      { id: VOL_278_ID, username: "278/002" },
    ]);
    expect(
      db.select().from(auditLog).where(eq(auditLog.action, "agenda.join")).all()[0]?.adf_id,
    ).toBe(ADF_279);
  });

  it("un membre de la federació es pot afegir a un esdeveniment FEDERACIO de la mateixa federació", async () => {
    const federationId = await createFederation([ADF_278, ADF_279]);
    seedEvent({
      id: "fed-279",
      adf_id: ADF_279,
      federation_id: federationId,
      visibilitat: "FEDERACIO",
    });

    const response = await toggleAssistencia("fed-279", coord278Cookie, true);

    expect(response.statusCode).toBe(200);
    expect((response.body as AgendaEvent).assistents).toEqual([
      { id: COORD_278_ID, username: "278/001" },
    ]);
  });

  it("l'admin es pot afegir a qualsevol esdeveniment i esborrar-lo esborra les assistències", async () => {
    const response = await toggleAssistencia("priv-279", adminCookie, true);
    expect(response.statusCode).toBe(200);
    expect((response.body as AgendaEvent).assistents).toHaveLength(1);

    const remove = await app.inject({
      method: "DELETE",
      url: `/api/agenda/priv-279?adf=${ADF_279}`,
      headers: { cookie: adminCookie },
    });
    expect(remove.statusCode).toBe(204);
    expect(db.select().from(agendaEvents).where(eq(agendaEvents.id, "priv-279")).get()).toBe(
      undefined,
    );
  });
});
