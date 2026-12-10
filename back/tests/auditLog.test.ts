import type { FastifyInstance } from "fastify";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { db } from "../src/db/index.js";
import { AuditRepository } from "../src/db/repositories/auditRepository.js";
import { auditLog } from "../src/db/schema.js";
import { createTestApp, loginCookie } from "./helpers/app.js";
import { ADF_278, ADMIN_ID, resetWorld } from "./helpers/db.js";

/**
 * Auditoria de les accions (ADR 0022): cada mutació deixa una fila amb actor,
 * entitat, ADF i un resum; «veure com» deixa l'actor real i l'efectiu; una
 * petició rebutjada no hi deixa res; la retenció esborra el que passa de 400
 * dies. Les línies no depenen de l'usuari (no hi ha clau forana a posta).
 */

let app: FastifyInstance;
let adminCookie: string;

function rows() {
  return db.select().from(auditLog).all();
}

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
});

describe("auditoria de mutacions", () => {
  it("crear un hidrant deixa actor, entitat, id i ADF", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/api/hidrants?adf=278",
      headers: { cookie: adminCookie },
      payload: { lat: 41.6, lon: 1.6 },
    });

    expect(response.statusCode).toBe(201);
    const created = response.json<{ id: string }>();
    expect(rows()).toEqual([
      expect.objectContaining({
        actor_id: ADMIN_ID,
        actor_name: "admin",
        effective_actor_id: null,
        action: "hidrant.create",
        entity: "hidrant",
        entity_id: created.id,
        adf_id: ADF_278,
      }),
    ]);
  });

  it("el resum no porta el cos de la petició", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/api/incidencies?adf=278",
      headers: { cookie: adminCookie },
      payload: {
        titol: "Fuita al carrer",
        tipus: "ALTRE",
        lat: 41.6,
        lon: 1.6,
        comentari: "MARKER-QUE-NO-HA-DE-SORTIR",
      },
    });

    expect(response.statusCode).toBe(201);
    const [row] = rows();
    expect(row?.action).toBe("incidencia.create");
    expect(row?.summary).toContain("Fuita al carrer");
    expect(row?.summary).not.toContain("MARKER-QUE-NO-HA-DE-SORTIR");
  });

  it("una petició rebutjada no hi deixa cap fila", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/api/hidrants?adf=278",
      payload: { lat: 41.6, lon: 1.6 },
    });

    expect(response.statusCode).toBe(401);
    expect(rows()).toEqual([]);
  });

  it("«veure com» desa l'actor real i l'efectiu", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/api/incidencies?adf=278",
      headers: {
        cookie: adminCookie,
        "x-view-role": "voluntari",
        "x-view-adf-id": "278",
      },
      payload: { titol: "Prova de vista", tipus: "ALTRE", lat: 41.6, lon: 1.6 },
    });

    expect(response.statusCode).toBe(201);
    const [row] = rows();
    expect(row?.actor_id).toBe(ADMIN_ID);
    expect(row?.effective_actor_id).toBe(ADMIN_ID);
  });

  it("l'auditoria sobreviu a l'usuari que la va provocar", async () => {
    const created = await app.inject({
      method: "POST",
      url: "/api/users",
      headers: { cookie: adminCookie },
      payload: { username: "278/099", role: "voluntari" },
    });
    expect(created.statusCode).toBe(201);
    const userId = created.json<{ id: string }>().id;

    const removed = await app.inject({
      method: "DELETE",
      url: `/api/users/${userId}`,
      headers: { cookie: adminCookie },
    });
    expect(removed.statusCode).toBe(200);

    const actions = rows().map((row) => row.action);
    expect(actions).toContain("usuari.create");
    expect(actions).toContain("usuari.delete");
    expect(rows().every((row) => row.actor_id === ADMIN_ID)).toBe(true);
  });

  it("les ADFs i els rols també queden auditats", async () => {
    const adf = await app.inject({
      method: "POST",
      url: "/api/adfs",
      headers: { cookie: adminCookie },
      payload: { id: 299, nom: "ADF de prova", osm_relations: ["R299"] },
    });
    expect(adf.statusCode).toBe(201);

    const updated = await app.inject({
      method: "PUT",
      url: "/api/adfs/299",
      headers: { cookie: adminCookie },
      payload: { nom: "ADF de prova (2)" },
    });
    expect(updated.statusCode).toBe(200);

    const actions = rows().map((row) => row.action);
    expect([...actions].sort()).toEqual(["adf.create", "adf.update"]);
  });
});

describe("lectura i retenció", () => {
  it("filtra per entitat i per ADF", () => {
    AuditRepository.insert({
      at: "2026-12-01T10:00:00.000Z",
      actor_id: ADMIN_ID,
      effective_actor_id: null,
      action: "hidrant.create",
      entity: "hidrant",
      entity_id: "h1",
      adf_id: ADF_278,
      summary: "Hidrant",
    });
    AuditRepository.insert({
      at: "2026-12-02T10:00:00.000Z",
      actor_id: ADMIN_ID,
      effective_actor_id: null,
      action: "adf.update",
      entity: "adf",
      entity_id: "278",
      adf_id: 279,
      summary: "ADF",
    });

    expect(AuditRepository.list({ entity: "adf" }).map((row) => row.entity_id)).toEqual(["278"]);
    expect(AuditRepository.list({ adfId: ADF_278 }).map((row) => row.entity)).toEqual(["hidrant"]);
  });

  it("desa els canvis abans i després d'una edició", async () => {
    const created = await app.inject({
      method: "POST",
      url: "/api/hidrants?adf=278",
      headers: { cookie: adminCookie },
      payload: { lat: 41.6, lon: 1.6 },
    });
    const id = created.json<{ id: string }>().id;

    await app.inject({
      method: "PUT",
      url: `/api/hidrants/${id}?adf=278`,
      headers: { cookie: adminCookie },
      payload: { service_tags: { observacions: "Clau al veí" } },
    });

    const [update] = rows().filter((row) => row.action === "hidrant.update");
    expect(update?.details?.changes).toEqual(
      expect.arrayContaining([{ field: "observacions", from: null, to: "Clau al veí" }]),
    );
  });

  it("la retenció general no toca l'historial dels hidrants", () => {
    const insert = (entity: "hidrant" | "adf", at: string) =>
      AuditRepository.insert({
        at,
        actor_id: ADMIN_ID,
        effective_actor_id: null,
        action: "prova",
        entity,
        entity_id: "1",
        adf_id: ADF_278,
        summary: "prova",
      });

    insert("hidrant", "2025-01-01T00:00:00.000Z");
    insert("adf", "2025-01-01T00:00:00.000Z");
    insert("hidrant", "2026-12-01T00:00:00.000Z");

    // Tall general (400 dies): la fila d'ADF marxa i els hidrants es queden.
    expect(
      AuditRepository.purgeBefore("2026-01-01T00:00:00.000Z", { exceptEntity: "hidrant" }),
    ).toBe(1);
    expect(rows().map((row) => row.entity)).toEqual(["hidrant", "hidrant"]);

    // El tall dels hidrants és més llarg, però quan arriba també els esborra.
    expect(AuditRepository.purgeEntityBefore("hidrant", "2026-01-01T00:00:00.000Z")).toBe(1);
    expect(rows().map((row) => row.at)).toEqual(["2026-12-01T00:00:00.000Z"]);
  });
});
