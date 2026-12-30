import { and, eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import type { PuntInteres } from "@territoriadf/contracts/puntsInteres";
import { db } from "../src/db/index.js";
import { auditLog, puntsInteres } from "../src/db/schema.js";
import { createTestApp, loginCookie } from "./helpers/app.js";
import type { ErrorBody } from "./helpers/types.js";
import { ADF_278, ADF_279, resetWorld } from "./helpers/db.js";

let app: FastifyInstance;
let adminCookie: string;
let coord278Cookie: string;
let coord279Cookie: string;
let voluntariCookie: string;

function seedPunt(overrides: Partial<PuntInteres> & { id: string; adf_id: number }): void {
  db.insert(puntsInteres)
    .values({
      titol: `Punt ${overrides.id}`,
      descripcio: null,
      icona: "💧",
      lat: 41.6,
      lon: 1.5,
      visibilitat: "ADF_PRIVADA",
      creat_per: null,
      creat_at: "2026-12-01T00:00:00.000Z",
      actualitzat_at: "2026-12-01T00:00:00.000Z",
      ...overrides,
    })
    .run();
}

function ids(punts: PuntInteres[]): string[] {
  return punts.map((punt) => punt.id).sort();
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
  seedPunt({ id: "priv-278", adf_id: ADF_278 });
  seedPunt({
    id: "shared-278",
    adf_id: ADF_278,
    visibilitat: "TOTES_ADFS",
    icona: "🤝",
  });
  seedPunt({ id: "priv-279", adf_id: ADF_279 });
  seedPunt({
    id: "shared-279",
    adf_id: ADF_279,
    visibilitat: "TOTES_ADFS",
    icona: "⚠️",
  });
});

describe("GET /api/punts-interes", () => {
  it("retorna 401 sense sessió", async () => {
    const response = await app.inject({
      method: "GET",
      url: `/api/punts-interes?adf=${ADF_278}`,
    });
    expect(response.statusCode).toBe(401);
  });

  it("retorna 400 sense ADF", async () => {
    const response = await app.inject({
      method: "GET",
      url: "/api/punts-interes",
      headers: { cookie: voluntariCookie },
    });
    expect(response.statusCode).toBe(400);
  });

  it("un voluntari veu la seva ADF i les compartides d'altres, i no les privades alienes", async () => {
    const response = await app.inject({
      method: "GET",
      url: `/api/punts-interes?adf=${ADF_278}`,
      headers: { cookie: voluntariCookie },
    });

    expect(response.statusCode).toBe(200);
    expect(ids(response.json<PuntInteres[]>())).toEqual(["priv-278", "shared-278", "shared-279"]);
  });

  it("un usuari d'una altra ADF no pot consultar una ADF aliena", async () => {
    const response = await app.inject({
      method: "GET",
      url: `/api/punts-interes?adf=${ADF_278}`,
      headers: { cookie: coord279Cookie },
    });

    expect(response.statusCode).toBe(403);
  });
});

describe("GET /api/punts-interes/:id", () => {
  it("retorna 401 sense sessió", async () => {
    const response = await app.inject({ method: "GET", url: "/api/punts-interes/priv-278" });
    expect(response.statusCode).toBe(401);
  });

  it("l'ADF creadora veu la seva privada i tothom veu les compartides", async () => {
    const own = await app.inject({
      method: "GET",
      url: "/api/punts-interes/priv-278",
      headers: { cookie: voluntariCookie },
    });
    expect(own.statusCode).toBe(200);
    expect(own.json<PuntInteres>().id).toBe("priv-278");

    const shared = await app.inject({
      method: "GET",
      url: "/api/punts-interes/shared-279",
      headers: { cookie: voluntariCookie },
    });
    expect(shared.statusCode).toBe(200);
  });

  it("una privada aliena respon 404 i l'admin la veu", async () => {
    const alien = await app.inject({
      method: "GET",
      url: "/api/punts-interes/priv-279",
      headers: { cookie: coord278Cookie },
    });
    expect(alien.statusCode).toBe(404);
    expect(alien.json<ErrorBody>().code).toBe("PUNT_INTERES_NOT_FOUND");

    const admin = await app.inject({
      method: "GET",
      url: "/api/punts-interes/priv-279",
      headers: { cookie: adminCookie },
    });
    expect(admin.statusCode).toBe(200);
  });
});

describe("POST /api/punts-interes", () => {
  it("un voluntari crea un punt privat de la seva ADF i queda auditat", async () => {
    const response = await app.inject({
      method: "POST",
      url: `/api/punts-interes?adf=${ADF_278}`,
      headers: { cookie: voluntariCookie },
      payload: {
        titol: "Presa del camí",
        descripcio: "A l'entrada del bosc",
        icona: "💧",
        lat: 41.62,
        lon: 1.52,
      },
    });

    expect(response.statusCode).toBe(201);
    const body = response.json<PuntInteres>();
    expect(body).toMatchObject({
      adf_id: ADF_278,
      titol: "Presa del camí",
      icona: "💧",
      visibilitat: "ADF_PRIVADA",
    });
    expect(body.creat_per).toBeTruthy();

    const auditRows = db
      .select()
      .from(auditLog)
      .where(and(eq(auditLog.entity, "punt_interes"), eq(auditLog.entity_id, body.id)))
      .all();
    expect(auditRows).toHaveLength(1);
    expect(auditRows[0]?.action).toBe("punt_interes.create");
    expect(auditRows[0]?.adf_id).toBe(ADF_278);
  });

  it("un voluntari no pot publicar un punt a totes les ADFs", async () => {
    const response = await app.inject({
      method: "POST",
      url: `/api/punts-interes?adf=${ADF_278}`,
      headers: { cookie: voluntariCookie },
      payload: {
        titol: "Trobada oberta",
        icona: "🤝",
        lat: 41.62,
        lon: 1.52,
        visibilitat: "TOTES_ADFS",
      },
    });

    expect(response.statusCode).toBe(403);
  });

  it("un coordinador sí que publica un punt a totes les ADFs", async () => {
    const response = await app.inject({
      method: "POST",
      url: `/api/punts-interes?adf=${ADF_278}`,
      headers: { cookie: coord278Cookie },
      payload: {
        titol: "Punt de trobada",
        icona: "🤝",
        lat: 41.62,
        lon: 1.52,
        visibilitat: "TOTES_ADFS",
      },
    });

    expect(response.statusCode).toBe(201);
    expect(response.json<PuntInteres>().visibilitat).toBe("TOTES_ADFS");
  });

  it("un coordinador no pot crear a una altra ADF", async () => {
    const response = await app.inject({
      method: "POST",
      url: `/api/punts-interes?adf=${ADF_279}`,
      headers: { cookie: coord278Cookie },
      payload: { titol: "Fora d'abast", icona: "📌", lat: 41.62, lon: 1.52 },
    });

    expect(response.statusCode).toBe(403);
  });

  it("l'admin pot crear a qualsevol ADF", async () => {
    const response = await app.inject({
      method: "POST",
      url: `/api/punts-interes?adf=${ADF_279}`,
      headers: { cookie: adminCookie },
      payload: { titol: "Trobada comarcal", icona: "🤝", lat: 41.62, lon: 1.52 },
    });

    expect(response.statusCode).toBe(201);
    expect(response.json<PuntInteres>().adf_id).toBe(ADF_279);
  });

  it("rebutja coordenades fora de rang i títols buits", async () => {
    const payload = { titol: "Prova", icona: "📌", lat: 41.62, lon: 1.52 };
    const lat = await app.inject({
      method: "POST",
      url: `/api/punts-interes?adf=${ADF_278}`,
      headers: { cookie: voluntariCookie },
      payload: { ...payload, lat: 95 },
    });
    const titol = await app.inject({
      method: "POST",
      url: `/api/punts-interes?adf=${ADF_278}`,
      headers: { cookie: voluntariCookie },
      payload: { ...payload, titol: "   " },
    });

    expect(lat.statusCode).toBe(400);
    expect(titol.statusCode).toBe(400);
  });
});

describe("PATCH i DELETE /api/punts-interes/:id", () => {
  it("un voluntari edita un punt de la seva ADF i l'auditoria guarda els canvis", async () => {
    const response = await app.inject({
      method: "PATCH",
      url: "/api/punts-interes/priv-278",
      headers: { cookie: voluntariCookie },
      payload: { titol: "Presa nova", icona: "🛤️" },
    });

    expect(response.statusCode).toBe(200);
    const body = response.json<PuntInteres>();
    expect(body.titol).toBe("Presa nova");
    expect(body.icona).toBe("🛤️");

    const rows = db
      .select()
      .from(auditLog)
      .where(and(eq(auditLog.entity, "punt_interes"), eq(auditLog.action, "punt_interes.update")))
      .all();
    expect(rows).toHaveLength(1);
    expect(rows[0]?.details?.changes.map((c) => c.field).sort()).toEqual(["icona", "titol"]);
  });

  it("un voluntari mou el punt canviant la posició", async () => {
    const response = await app.inject({
      method: "PATCH",
      url: "/api/punts-interes/priv-278",
      headers: { cookie: voluntariCookie },
      payload: { lat: 41.71, lon: 1.61 },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json<PuntInteres>()).toMatchObject({ lat: 41.71, lon: 1.61 });
  });

  it("un voluntari edita el text d'un punt compartit propi sense canviar-ne la visibilitat", async () => {
    const sameVisibility = await app.inject({
      method: "PATCH",
      url: "/api/punts-interes/shared-278",
      headers: { cookie: voluntariCookie },
      payload: { titol: "Trobada revisada", visibilitat: "TOTES_ADFS" },
    });
    expect(sameVisibility.statusCode).toBe(200);

    const privat = await app.inject({
      method: "PATCH",
      url: "/api/punts-interes/shared-278",
      headers: { cookie: voluntariCookie },
      payload: { visibilitat: "ADF_PRIVADA" },
    });
    expect(privat.statusCode).toBe(403);
    expect(privat.json<ErrorBody>().code).toBe("PUNT_INTERES_FORBIDDEN");
  });

  it("un coordinador públic i retira la visibilitat compartida", async () => {
    const share = await app.inject({
      method: "PATCH",
      url: "/api/punts-interes/priv-278",
      headers: { cookie: coord278Cookie },
      payload: { visibilitat: "TOTES_ADFS" },
    });
    expect(share.statusCode).toBe(200);
    expect(share.json<PuntInteres>().visibilitat).toBe("TOTES_ADFS");

    const unshare = await app.inject({
      method: "PATCH",
      url: "/api/punts-interes/priv-278",
      headers: { cookie: coord278Cookie },
      payload: { visibilitat: "ADF_PRIVADA" },
    });
    expect(unshare.statusCode).toBe(200);
    expect(unshare.json<PuntInteres>().visibilitat).toBe("ADF_PRIVADA");
  });

  it("un coordinador d'una altra ADF no pot editar una privada (404) ni una compartida (403)", async () => {
    const privat = await app.inject({
      method: "PATCH",
      url: "/api/punts-interes/priv-278",
      headers: { cookie: coord279Cookie },
      payload: { titol: "Canvi", adf_id: ADF_279 },
    });
    expect(privat.statusCode).toBe(404);
    expect(privat.json<ErrorBody>().code).toBe("PUNT_INTERES_NOT_FOUND");

    const shared = await app.inject({
      method: "PATCH",
      url: "/api/punts-interes/shared-278",
      headers: { cookie: coord279Cookie },
      payload: { titol: "Canvi", adf_id: ADF_279 },
    });
    expect(shared.statusCode).toBe(403);
    expect(shared.json<ErrorBody>().code).toBe("PUNT_INTERES_FORBIDDEN");
  });

  it("l'admin edita qualsevol punt i no es pot canviar l'ADF creadora amb un PATCH", async () => {
    const response = await app.inject({
      method: "PATCH",
      url: "/api/punts-interes/priv-279",
      headers: { cookie: adminCookie },
      payload: { titol: "Des de l'admin", adf_id: ADF_278 },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json<PuntInteres>()).toMatchObject({
      titol: "Des de l'admin",
      adf_id: ADF_279,
    });
  });

  it("un voluntari esborra un punt que ha creat ell", async () => {
    const created = await app.inject({
      method: "POST",
      url: `/api/punts-interes?adf=${ADF_278}`,
      headers: { cookie: voluntariCookie },
      payload: { titol: "Propi", icona: "📌", lat: 41.62, lon: 1.52 },
    });
    expect(created.statusCode).toBe(201);
    const id = created.json<PuntInteres>().id;

    const response = await app.inject({
      method: "DELETE",
      url: `/api/punts-interes/${id}?adf=${ADF_278}`,
      headers: { cookie: voluntariCookie },
    });
    expect(response.statusCode).toBe(204);
    const row = db.select().from(puntsInteres).where(eq(puntsInteres.id, id)).get();
    expect(row).toBeUndefined();
  });

  it("un voluntari no esborra un punt d'una altra persona, però un coordinador sí que el pot esborrar", async () => {
    const forbidden = await app.inject({
      method: "DELETE",
      url: `/api/punts-interes/priv-278?adf=${ADF_278}`,
      headers: { cookie: voluntariCookie },
    });
    expect(forbidden.statusCode).toBe(403);

    const response = await app.inject({
      method: "DELETE",
      url: `/api/punts-interes/priv-278?adf=${ADF_278}`,
      headers: { cookie: coord278Cookie },
    });

    expect(response.statusCode).toBe(204);
    const row = db.select().from(puntsInteres).where(eq(puntsInteres.id, "priv-278")).get();
    expect(row).toBeUndefined();
    const auditRows = db
      .select()
      .from(auditLog)
      .where(eq(auditLog.action, "punt_interes.delete"))
      .all();
    expect(auditRows).toHaveLength(1);
  });

  it("un coordinador no esborra un punt compartit d'una altra ADF (403); l'admin sí", async () => {
    const forbidden = await app.inject({
      method: "DELETE",
      url: "/api/punts-interes/shared-279",
      headers: { cookie: coord278Cookie },
    });
    expect(forbidden.statusCode).toBe(403);

    const admin = await app.inject({
      method: "DELETE",
      url: "/api/punts-interes/shared-279",
      headers: { cookie: adminCookie },
    });
    expect(admin.statusCode).toBe(204);
  });
});
