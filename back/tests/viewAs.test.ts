import type { FastifyInstance } from "fastify";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { db } from "../src/db/index.js";
import { incidencies } from "../src/db/schema.js";
import type { IncidenciaEstat, IncidenciaVisibilitat } from "../src/types.js";
import { createTestApp, loginCookie } from "./helpers/app.js";
import type { ErrorBody, HidrantFeatures } from "./helpers/types.js";
import { ADF_278, ADF_279, resetWorld } from "./helpers/db.js";

/**
 * Mode «veure com» (ADR 0008): l'admin envia `x-view-role` + `x-view-adf-id` i
 * el backend aplica el rol i l'ADF efectius d'aquella petició. Aquestes
 * capçaleres només degraden una sessió d'admin; una altra sessió les ignora.
 */

let app: FastifyInstance;
let adminCookie: string;
let coord278Cookie: string;
let voluntariCookie: string;

const INCIDENCIES = [
  { id: "inc-public-278", adf: ADF_278, visibilitat: "PUBLICA" },
  { id: "inc-public-279", adf: ADF_279, visibilitat: "PUBLICA" },
  { id: "inc-shared-278", adf: ADF_278, visibilitat: "TOTES_ADFS" },
  { id: "inc-private-278", adf: ADF_278, visibilitat: "ADF_PRIVADA" },
  { id: "inc-private-279", adf: ADF_279, visibilitat: "ADF_PRIVADA" },
] as const;

const VISIBLES_278 = ["inc-private-278", "inc-public-278", "inc-public-279", "inc-shared-278"];

function seedIncidencies(): void {
  for (const incidencia of INCIDENCIES) {
    db.insert(incidencies)
      .values({
        id: incidencia.id,
        titol: `Incidència ${incidencia.id}`,
        tipus: "ALTRE",
        adf_id: incidencia.adf,
        lat: 41.6,
        lon: 1.6,
        visibilitat: incidencia.visibilitat as IncidenciaVisibilitat,
        estat: "CREAT" as IncidenciaEstat,
      })
      .run();
  }
}

function featureIds(body: HidrantFeatures): string[] {
  return body.features.map((feature) => feature.id).sort();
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
  seedIncidencies();
});

describe("mode «veure com»: l'admin es degrada", () => {
  it("sense capçaleres ho veu tot, de totes les ADF", async () => {
    const response = await app.inject({
      method: "GET",
      url: "/api/incidencies",
      headers: { cookie: adminCookie },
    });

    expect(response.statusCode).toBe(200);
    expect(featureIds(response.json<HidrantFeatures>())).toEqual([
      "inc-private-278",
      "inc-private-279",
      "inc-public-278",
      "inc-public-279",
      "inc-shared-278",
    ]);
  });

  it("degradat a voluntari veu exactament el que veu un voluntari", async () => {
    const asVoluntari = await app.inject({
      method: "GET",
      url: `/api/incidencies?adf=${ADF_278}`,
      headers: { cookie: voluntariCookie },
    });
    const asAdminView = await app.inject({
      method: "GET",
      url: `/api/incidencies?adf=${ADF_278}`,
      headers: {
        cookie: adminCookie,
        "x-view-role": "voluntari",
        "x-view-adf-id": String(ADF_278),
      },
    });

    expect(asAdminView.statusCode).toBe(200);
    expect(featureIds(asAdminView.json<HidrantFeatures>())).toEqual(
      featureIds(asVoluntari.json<HidrantFeatures>()),
    );
    expect(featureIds(asAdminView.json<HidrantFeatures>())).toEqual(VISIBLES_278);
  });

  it("degradat a una altra ADF deixa de veure'n les privades", async () => {
    const forbidden = await app.inject({
      method: "GET",
      url: "/api/incidencies/inc-private-279",
      headers: {
        cookie: adminCookie,
        "x-view-role": "voluntari",
        "x-view-adf-id": String(ADF_278),
      },
    });
    const allowed = await app.inject({
      method: "GET",
      url: "/api/incidencies/inc-private-279",
      headers: { cookie: adminCookie },
    });

    expect(forbidden.statusCode).toBe(404);
    expect(allowed.statusCode).toBe(200);
  });
});

describe("mode «veure com»: visibilitat d'incidències", () => {
  it("la vista sense ADF només veu les públiques i les compartides", async () => {
    const response = await app.inject({
      method: "GET",
      url: `/api/incidencies?adf=${ADF_278}`,
      headers: { cookie: adminCookie, "x-view-role": "voluntari" },
    });

    expect(featureIds(response.json<HidrantFeatures>())).toEqual([
      "inc-public-278",
      "inc-public-279",
      "inc-shared-278",
    ]);
  });

  it("la vista amb ADF veu les privades d'aquella ADF i no les de les altres", async () => {
    const response = await app.inject({
      method: "GET",
      url: "/api/incidencies",
      headers: {
        cookie: adminCookie,
        "x-view-role": "voluntari",
        "x-view-adf-id": String(ADF_278),
      },
    });

    expect(featureIds(response.json<HidrantFeatures>())).toEqual(VISIBLES_278);
  });
});

describe("mode «veure com»: vista pública", () => {
  it("l'admin amb `x-view-role: public` veu el mateix que un anònim", async () => {
    const anonymous = await app.inject({
      method: "GET",
      url: `/api/incidencies?adf=${ADF_278}`,
    });
    const asPublic = await app.inject({
      method: "GET",
      url: `/api/incidencies?adf=${ADF_278}`,
      headers: { cookie: adminCookie, "x-view-role": "public" },
    });

    expect(asPublic.statusCode).toBe(200);
    expect(featureIds(asPublic.json<HidrantFeatures>())).toEqual(
      featureIds(anonymous.json<HidrantFeatures>()),
    );
    expect(featureIds(asPublic.json<HidrantFeatures>())).toEqual([
      "inc-public-278",
      "inc-public-279",
    ]);
  });

  it("la vista pública no pot mutar: la petició és anònima", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/api/incidencies",
      headers: { cookie: adminCookie, "x-view-role": "public" },
      payload: { titol: "Foc", tipus: "FOC", lat: 41.6, lon: 1.6 },
    });

    expect(response.statusCode).toBe(401);
  });
});

describe("mode «veure com»: cap sessió que no sigui admin no escala", () => {
  it("un coordinador que envia les capçaleres continua veient només la seva ADF", async () => {
    const response = await app.inject({
      method: "GET",
      url: "/api/incidencies",
      headers: {
        cookie: coord278Cookie,
        "x-view-role": "admin",
        "x-view-adf-id": String(ADF_279),
      },
    });

    expect(response.statusCode).toBe(200);
    expect(featureIds(response.json<HidrantFeatures>())).toEqual(VISIBLES_278);
  });

  it("un coordinador no pot escriure a l'ADF que diu la capçalera", async () => {
    const response = await app.inject({
      method: "POST",
      url: `/api/incidencies?adf=${ADF_279}`,
      headers: {
        cookie: coord278Cookie,
        "x-view-role": "coordinador",
        "x-view-adf-id": String(ADF_279),
      },
      payload: { titol: "Foc", tipus: "FOC", lat: 41.6, lon: 1.6 },
    });

    expect(response.statusCode).toBe(403);
    expect(response.json<ErrorBody>().code).toBe("ADF_FORBIDDEN");
  });

  it("un coordinador que envia `x-view-role: public` no perd la seva sessió", async () => {
    const response = await app.inject({
      method: "GET",
      url: `/api/incidencies?adf=${ADF_278}`,
      headers: { cookie: coord278Cookie, "x-view-role": "public" },
    });

    expect(response.statusCode).toBe(200);
    expect(featureIds(response.json<HidrantFeatures>())).toEqual(VISIBLES_278);
  });

  it("un valor de rol que no és una degradació s'ignora", async () => {
    const response = await app.inject({
      method: "GET",
      url: "/api/incidencies/inc-private-279",
      headers: { cookie: adminCookie, "x-view-role": "admin" },
    });

    expect(response.statusCode).toBe(200);
  });
});

describe("mode «veure com»: l'ADF de la vista s'aplica a l'abast", () => {
  it("l'admin no pot mutar l'ADF que no és la de la vista", async () => {
    const response = await app.inject({
      method: "POST",
      url: `/api/incidencies?adf=${ADF_278}`,
      headers: {
        cookie: adminCookie,
        "x-view-role": "coordinador",
        "x-view-adf-id": String(ADF_279),
      },
      payload: { titol: "Foc", tipus: "FOC", lat: 41.6, lon: 1.6 },
    });

    expect(response.statusCode).toBe(403);
    expect(response.json<ErrorBody>().code).toBe("ADF_FORBIDDEN");
  });

  it("l'admin muta a l'ADF de la vista amb el rol de la vista", async () => {
    const response = await app.inject({
      method: "POST",
      url: `/api/incidencies?adf=${ADF_279}`,
      headers: {
        cookie: adminCookie,
        "x-view-role": "coordinador",
        "x-view-adf-id": String(ADF_279),
      },
      payload: {
        titol: "Foc",
        tipus: "FOC",
        visibilitat: "PUBLICA",
        lat: 41.6,
        lon: 1.6,
      },
    });

    expect(response.statusCode).toBe(201);
    const body = response.json<{ adf_id: number; visibilitat: string }>();
    expect(body.adf_id).toBe(ADF_279);
    // Només un coordinador pot triar la visibilitat inicial: la vista és efectiva.
    expect(body.visibilitat).toBe("PUBLICA");
  });
});
