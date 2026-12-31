import { and, eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import type { AgendaTask } from "@territoriadf/contracts/agenda";
import { db } from "../src/db/index.js";
import { agendaTasks, auditLog } from "../src/db/schema.js";
import { createTestApp, loginCookie } from "./helpers/app.js";
import type { ErrorBody } from "./helpers/types.js";
import {
  ADF_278,
  ADF_279,
  COORD_278_ID,
  COORD_279_ID,
  VOL_278_ID,
  resetWorld,
} from "./helpers/db.js";

let app: FastifyInstance;
let adminCookie: string;
let coord278Cookie: string;
let coord279Cookie: string;
let voluntariCookie: string;

function seedTask(overrides: Partial<AgendaTask> & { id: string; adf_id: number }): void {
  db.insert(agendaTasks)
    .values({
      titol: `Tasca ${overrides.id}`,
      descripcio: null,
      data: null,
      feta: false,
      feta_at: null,
      assignats: [],
      creat_per: null,
      creat_at: "2026-12-01T00:00:00.000Z",
      actualitzat_at: "2026-12-01T00:00:00.000Z",
      ...overrides,
    })
    .run();
}

function ids(tasks: AgendaTask[]): string[] {
  return tasks.map((task) => task.id);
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
  seedTask({ id: "task-278", adf_id: ADF_278, titol: "Revisar extintors" });
  seedTask({ id: "task-279", adf_id: ADF_279, titol: "Tasca aliena" });
});

describe("GET /api/agenda/tasques", () => {
  it("retorna 401 sense sessió", async () => {
    const response = await app.inject({
      method: "GET",
      url: `/api/agenda/tasques?adf=${ADF_278}`,
    });
    expect(response.statusCode).toBe(401);
  });

  it("retorna 400 sense ADF", async () => {
    const response = await app.inject({
      method: "GET",
      url: "/api/agenda/tasques",
      headers: { cookie: voluntariCookie },
    });
    expect(response.statusCode).toBe(400);
  });

  it("un voluntari veu les tasques de la seva ADF i cap altra", async () => {
    const response = await app.inject({
      method: "GET",
      url: `/api/agenda/tasques?adf=${ADF_278}`,
      headers: { cookie: voluntariCookie },
    });

    expect(response.statusCode).toBe(200);
    expect(ids(response.json<AgendaTask[]>())).toEqual(["task-278"]);
  });

  it("un usuari d'una altra ADF no pot consultar una ADF aliena", async () => {
    const response = await app.inject({
      method: "GET",
      url: `/api/agenda/tasques?adf=${ADF_278}`,
      headers: { cookie: coord279Cookie },
    });

    expect(response.statusCode).toBe(403);
  });
});

describe("POST /api/agenda/tasques", () => {
  it("un voluntari no pot crear tasques", async () => {
    const response = await app.inject({
      method: "POST",
      url: `/api/agenda/tasques?adf=${ADF_278}`,
      headers: { cookie: voluntariCookie },
      payload: { titol: "Nova tasca" },
    });

    expect(response.statusCode).toBe(403);
  });

  it("un coordinador crea una tasca a la seva ADF i queda auditada", async () => {
    const response = await app.inject({
      method: "POST",
      url: `/api/agenda/tasques?adf=${ADF_278}`,
      headers: { cookie: coord278Cookie },
      payload: { titol: "Revisar extintors", descripcio: "Abans de Nadal", data: "2026-12-20" },
    });

    expect(response.statusCode).toBe(201);
    const body = response.json<AgendaTask>();
    expect(body.adf_id).toBe(ADF_278);
    expect(body.feta).toBe(false);
    expect(body.data).toBe("2026-12-20");
    expect(body.creat_per).toBeTruthy();

    const auditRows = db
      .select()
      .from(auditLog)
      .where(and(eq(auditLog.entity, "agenda"), eq(auditLog.entity_id, body.id)))
      .all();
    expect(auditRows).toHaveLength(1);
    expect(auditRows[0]?.action).toBe("agenda.task.create");
    expect(auditRows[0]?.adf_id).toBe(ADF_278);
  });

  it("un coordinador assigna la tasca a diversos membres de la seva ADF", async () => {
    const response = await app.inject({
      method: "POST",
      url: `/api/agenda/tasques?adf=${ADF_278}`,
      headers: { cookie: coord278Cookie },
      payload: {
        titol: "Trucar a la companyia",
        assignats: [VOL_278_ID, COORD_278_ID],
      },
    });

    expect(response.statusCode).toBe(201);
    const body = response.json<AgendaTask>();
    expect(body.assignats).toEqual([
      { id: COORD_278_ID, username: "278/001" },
      { id: VOL_278_ID, username: "278/002" },
    ]);
    expect(body.feta_at).toBeNull();
  });

  it("rebutja assignar una tasca a un usuari d'una altra ADF o inexistent", async () => {
    const otherAdf = await app.inject({
      method: "POST",
      url: `/api/agenda/tasques?adf=${ADF_278}`,
      headers: { cookie: coord278Cookie },
      payload: { titol: "Assignació dolenta", assignats: [COORD_279_ID] },
    });
    const missing = await app.inject({
      method: "POST",
      url: `/api/agenda/tasques?adf=${ADF_278}`,
      headers: { cookie: coord278Cookie },
      payload: { titol: "Assignació inventada", assignats: ["no-existeix"] },
    });

    expect(otherAdf.statusCode).toBe(400);
    expect(otherAdf.json<ErrorBody>().code).toBe("AGENDA_TASK_ASSIGNEE_INVALID");
    expect(missing.statusCode).toBe(400);
    expect(missing.json<ErrorBody>().code).toBe("AGENDA_TASK_ASSIGNEE_INVALID");
  });

  it("un coordinador no pot crear a una altra ADF", async () => {
    const response = await app.inject({
      method: "POST",
      url: `/api/agenda/tasques?adf=${ADF_279}`,
      headers: { cookie: coord278Cookie },
      payload: { titol: "Fora d'abast" },
    });

    expect(response.statusCode).toBe(403);
  });

  it("retorna 400 si la data límit no té el format YYYY-MM-DD", async () => {
    const response = await app.inject({
      method: "POST",
      url: `/api/agenda/tasques?adf=${ADF_278}`,
      headers: { cookie: coord278Cookie },
      payload: { titol: "Data dolenta", data: "20/12/2026" },
    });

    expect(response.statusCode).toBe(400);
  });

  it("l'admin pot crear a qualsevol ADF", async () => {
    const response = await app.inject({
      method: "POST",
      url: `/api/agenda/tasques?adf=${ADF_279}`,
      headers: { cookie: adminCookie },
      payload: { titol: "Tasca d'administració" },
    });

    expect(response.statusCode).toBe(201);
    expect(response.json<AgendaTask>().adf_id).toBe(ADF_279);
  });
});

describe("PATCH /api/agenda/tasques/:id/fet", () => {
  it("un voluntari marca la seva tasca com a feta i queda auditada", async () => {
    const response = await app.inject({
      method: "PATCH",
      url: `/api/agenda/tasques/task-278/fet?adf=${ADF_278}`,
      headers: { cookie: voluntariCookie },
      payload: { feta: true },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json<AgendaTask>().feta).toBe(true);
    const auditRows = db
      .select()
      .from(auditLog)
      .where(eq(auditLog.action, "agenda.task.toggle"))
      .all();
    expect(auditRows).toHaveLength(1);
    expect(auditRows[0]?.adf_id).toBe(ADF_278);
  });

  it("marcar feta desa la data de fet i tornar-la a pendent la buida", async () => {
    const done = await app.inject({
      method: "PATCH",
      url: `/api/agenda/tasques/task-278/fet?adf=${ADF_278}`,
      headers: { cookie: voluntariCookie },
      payload: { feta: true },
    });
    expect(done.json<AgendaTask>().feta_at).toEqual(expect.any(String));

    const pending = await app.inject({
      method: "PATCH",
      url: `/api/agenda/tasques/task-278/fet?adf=${ADF_278}`,
      headers: { cookie: voluntariCookie },
      payload: { feta: false },
    });
    expect(pending.statusCode).toBe(200);
    expect(pending.json<AgendaTask>().feta_at).toBeNull();
  });

  it("un voluntari no pot tocar una tasca d'una altra ADF", async () => {
    const response = await app.inject({
      method: "PATCH",
      url: "/api/agenda/tasques/task-279/fet",
      headers: { cookie: voluntariCookie },
      payload: { feta: true },
    });

    expect(response.statusCode).toBe(404);
    expect(response.json<ErrorBody>().code).toBe("AGENDA_TASK_NOT_FOUND");
  });
});

describe("PATCH /api/agenda/tasques/:id/assignat", () => {
  it("un voluntari s'afegeix i es treu de la tasca ell mateix amb auditoria", async () => {
    const join = await app.inject({
      method: "PATCH",
      url: `/api/agenda/tasques/task-278/assignat?adf=${ADF_278}`,
      headers: { cookie: voluntariCookie },
      payload: { assignat: true },
    });

    expect(join.statusCode).toBe(200);
    expect(join.json<AgendaTask>().assignats).toEqual([{ id: VOL_278_ID, username: "278/002" }]);
    const afterJoin = db
      .select()
      .from(auditLog)
      .where(eq(auditLog.action, "agenda.task.join"))
      .all();
    expect(afterJoin).toHaveLength(1);

    const leave = await app.inject({
      method: "PATCH",
      url: `/api/agenda/tasques/task-278/assignat?adf=${ADF_278}`,
      headers: { cookie: voluntariCookie },
      payload: { assignat: false },
    });
    expect(leave.statusCode).toBe(200);
    expect(leave.json<AgendaTask>().assignats).toEqual([]);
    const afterLeave = db
      .select()
      .from(auditLog)
      .where(eq(auditLog.action, "agenda.task.leave"))
      .all();
    expect(afterLeave).toHaveLength(1);
  });

  it("treure's d'una tasca on no hi és no genera cap canvi", async () => {
    const response = await app.inject({
      method: "PATCH",
      url: `/api/agenda/tasques/task-278/assignat?adf=${ADF_278}`,
      headers: { cookie: voluntariCookie },
      payload: { assignat: false },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json<AgendaTask>().assignats).toEqual([]);
    expect(
      db.select().from(auditLog).where(eq(auditLog.action, "agenda.task.leave")).all(),
    ).toHaveLength(0);
  });

  it("un usuari d'una altra ADF no es pot afegir a una tasca aliena", async () => {
    const response = await app.inject({
      method: "PATCH",
      url: `/api/agenda/tasques/task-278/assignat?adf=${ADF_278}`,
      headers: { cookie: coord279Cookie },
      payload: { assignat: true },
    });

    expect(response.statusCode).toBe(403);
  });
});

describe("PATCH i DELETE /api/agenda/tasques/:id", () => {
  it("un voluntari no pot editar ni esborrar tasques", async () => {
    const edit = await app.inject({
      method: "PATCH",
      url: `/api/agenda/tasques/task-278?adf=${ADF_278}`,
      headers: { cookie: voluntariCookie },
      payload: { titol: "Canvi" },
    });
    const remove = await app.inject({
      method: "DELETE",
      url: `/api/agenda/tasques/task-278?adf=${ADF_278}`,
      headers: { cookie: voluntariCookie },
    });

    expect(edit.statusCode).toBe(403);
    expect(remove.statusCode).toBe(403);
  });

  it("el coordinador edita una tasca seva i l'auditoria guarda els canvis", async () => {
    const response = await app.inject({
      method: "PATCH",
      url: `/api/agenda/tasques/task-278?adf=${ADF_278}`,
      headers: { cookie: coord278Cookie },
      payload: { titol: "Revisar extintors i mànegues", data: "2026-12-22" },
    });

    expect(response.statusCode).toBe(200);
    const body = response.json<AgendaTask>();
    expect(body.titol).toBe("Revisar extintors i mànegues");
    expect(body.data).toBe("2026-12-22");

    const rows = db.select().from(auditLog).where(eq(auditLog.action, "agenda.task.update")).all();
    expect(rows).toHaveLength(1);
    expect(rows[0]?.details?.changes.map((c) => c.field).sort()).toEqual(["data", "titol"]);
  });

  it("el coordinador assigna i desassigna una tasca i l'auditoria ho guarda", async () => {
    const assign = await app.inject({
      method: "PATCH",
      url: `/api/agenda/tasques/task-278?adf=${ADF_278}`,
      headers: { cookie: coord278Cookie },
      payload: { assignats: [VOL_278_ID, COORD_278_ID] },
    });

    expect(assign.statusCode).toBe(200);
    expect(assign.json<AgendaTask>().assignats).toEqual([
      { id: COORD_278_ID, username: "278/001" },
      { id: VOL_278_ID, username: "278/002" },
    ]);
    const rows = db.select().from(auditLog).where(eq(auditLog.action, "agenda.task.update")).all();
    expect(rows[0]?.details?.changes.map((change) => change.field)).toContain("assignats");

    const unassign = await app.inject({
      method: "PATCH",
      url: `/api/agenda/tasques/task-278?adf=${ADF_278}`,
      headers: { cookie: coord278Cookie },
      payload: { assignats: [] },
    });
    expect(unassign.json<AgendaTask>().assignats).toEqual([]);
  });

  it("no es pot assignar una tasca a un membre d'una altra ADF", async () => {
    const response = await app.inject({
      method: "PATCH",
      url: `/api/agenda/tasques/task-278?adf=${ADF_278}`,
      headers: { cookie: coord278Cookie },
      payload: { assignats: [COORD_279_ID] },
    });

    expect(response.statusCode).toBe(400);
    expect(response.json<ErrorBody>().code).toBe("AGENDA_TASK_ASSIGNEE_INVALID");
  });

  it("un coordinador d'una altra ADF no pot editar una tasca aliena (404)", async () => {
    const response = await app.inject({
      method: "PATCH",
      url: "/api/agenda/tasques/task-278",
      headers: { cookie: coord279Cookie },
      payload: { titol: "Canvi" },
    });

    expect(response.statusCode).toBe(404);
    expect(response.json<ErrorBody>().code).toBe("AGENDA_TASK_NOT_FOUND");
  });

  it("el coordinador esborra una tasca seva i queda auditada", async () => {
    const response = await app.inject({
      method: "DELETE",
      url: `/api/agenda/tasques/task-278?adf=${ADF_278}`,
      headers: { cookie: coord278Cookie },
    });

    expect(response.statusCode).toBe(204);
    const row = db.select().from(agendaTasks).where(eq(agendaTasks.id, "task-278")).get();
    expect(row).toBeUndefined();
    const auditRows = db
      .select()
      .from(auditLog)
      .where(eq(auditLog.action, "agenda.task.delete"))
      .all();
    expect(auditRows).toHaveLength(1);
  });

  it("l'admin pot esborrar una tasca de qualsevol ADF", async () => {
    const response = await app.inject({
      method: "DELETE",
      url: "/api/agenda/tasques/task-279",
      headers: { cookie: adminCookie },
    });

    expect(response.statusCode).toBe(204);
  });
});
