import type { FastifyInstance } from "fastify";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import type { AgendaEvent } from "@territoriadf/contracts/agenda";
import type {
  FederationAnnouncement,
  FederationWithMembers,
} from "@territoriadf/contracts/federations";
import type { SessionUser } from "@territoriadf/contracts/users";
import { db } from "../src/db/index.js";
import { agendaEvents, auditLog, incidencies } from "../src/db/schema.js";
import { createTestApp, loginCookie } from "./helpers/app.js";
import type { ErrorBody } from "./helpers/types.js";
import { ADF_278, ADF_279, COORD_278_ID, createAdf, createUser, resetWorld } from "./helpers/db.js";

let app: FastifyInstance;
let adminCookie: string;
let coord278Cookie: string;
let coord279Cookie: string;
let voluntariCookie: string;

const FROM = "2026-12-01T00:00:00.000Z";
const TO = "2026-12-31T23:59:59.999Z";

function seedEvent(id: string, adfId: number, visibilitat: AgendaEvent["visibilitat"]): void {
  db.insert(agendaEvents)
    .values({
      id,
      adf_id: adfId,
      titol: `Esdeveniment ${id}`,
      tipus: "assemblea",
      inici: "2026-12-10T09:00:00.000Z",
      fi: "2026-12-10T10:00:00.000Z",
      visibilitat,
    })
    .run();
}

function addUser280(): string {
  createAdf(280);
  createUser({ id: "user-coord-280", username: "280/001", role: "coordinador", adfId: 280 });
  return "280/001";
}

async function createFederation(
  nom: string,
  adfIds: number[] = [],
): Promise<FederationWithMembers> {
  const created = await app.inject({
    method: "POST",
    url: "/api/federations",
    headers: { cookie: adminCookie },
    payload: { nom },
  });
  expect(created.statusCode).toBe(201);
  const federation = created.json<FederationWithMembers>();
  if (adfIds.length === 0) {
    return federation;
  }
  return updateFederation(federation.id, { adf_ids: adfIds });
}

async function updateFederation(
  id: number,
  payload: { nom?: string; adf_ids?: number[] },
): Promise<FederationWithMembers> {
  const response = await app.inject({
    method: "PUT",
    url: `/api/federations/${id}`,
    headers: { cookie: adminCookie },
    payload,
  });
  expect(response.statusCode).toBe(200);
  return response.json<FederationWithMembers>();
}

async function addMember(federationId: number, userId: string): Promise<void> {
  const response = await app.inject({
    method: "POST",
    url: `/api/federations/${federationId}/members`,
    headers: { cookie: adminCookie },
    payload: { user_id: userId },
  });
  expect(response.statusCode).toBe(201);
}

async function createAnnouncement(
  federationId: number,
  cookie: string,
  titol = "Assemblea comarcal",
): Promise<FederationAnnouncement> {
  const response = await app.inject({
    method: "POST",
    url: `/api/federations/${federationId}/announcements`,
    headers: { cookie },
    payload: { titol, cos: "Text del comunicat" },
  });
  expect(response.statusCode).toBe(201);
  return response.json<FederationAnnouncement>();
}

async function me(cookie: string): Promise<SessionUser> {
  const response = await app.inject({
    method: "GET",
    url: "/api/auth/me",
    headers: { cookie },
  });
  expect(response.statusCode).toBe(200);
  return response.json<{ user: SessionUser }>().user;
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
});

describe("federacions (admin)", () => {
  it("és només per a admin i valida la sessió", async () => {
    const anonymous = await app.inject({ method: "GET", url: "/api/federations" });
    expect(anonymous.statusCode).toBe(401);
    const forbidden = await app.inject({
      method: "GET",
      url: "/api/federations",
      headers: { cookie: coord278Cookie },
    });
    expect(forbidden.statusCode).toBe(403);
    const createForbidden = await app.inject({
      method: "POST",
      url: "/api/federations",
      headers: { cookie: coord278Cookie },
      payload: { nom: "No permesa" },
    });
    expect(createForbidden.statusCode).toBe(403);
  });

  it("crea, renombra, assigna ADFs i esborra una federació", async () => {
    const federation = await createFederation("Comarcal", [ADF_278]);
    expect(federation.adfs.map((adf) => adf.id)).toEqual([ADF_278]);

    const renamed = await updateFederation(federation.id, { nom: "Comarcal 2" });
    expect(renamed.nom).toBe("Comarcal 2");
    expect(renamed.adfs.map((adf) => adf.id)).toEqual([ADF_278]);

    const list = await app.inject({
      method: "GET",
      url: "/api/federations",
      headers: { cookie: adminCookie },
    });
    expect(list.statusCode).toBe(200);
    expect(list.json<FederationWithMembers[]>().map((item) => item.id)).toEqual([federation.id]);

    const mine = await app.inject({
      method: "GET",
      url: "/api/federation",
      headers: { cookie: coord278Cookie },
    });
    expect(mine.statusCode).toBe(200);
    expect(mine.json<{ federation: { id: number; nom: string } }>().federation).toMatchObject({
      id: federation.id,
      nom: "Comarcal 2",
    });

    const deleted = await app.inject({
      method: "DELETE",
      url: `/api/federations/${federation.id}`,
      headers: { cookie: adminCookie },
    });
    expect(deleted.statusCode).toBe(204);
    const after = await app.inject({
      method: "GET",
      url: "/api/federation",
      headers: { cookie: coord278Cookie },
    });
    expect(after.json<{ federation: null }>()).toEqual({ federation: null });
  });

  it("rebutja ADFs inexistents i conflictes entre federacions", async () => {
    const first = await createFederation("A", [ADF_278]);
    const second = await createFederation("B");

    const conflict = await app.inject({
      method: "PUT",
      url: `/api/federations/${second.id}`,
      headers: { cookie: adminCookie },
      payload: { adf_ids: [ADF_279, ADF_278] },
    });
    expect(conflict.statusCode).toBe(409);
    expect(conflict.json<ErrorBody>().code).toBe("FEDERATION_ADF_CONFLICT");

    const missing = await app.inject({
      method: "PUT",
      url: `/api/federations/${second.id}`,
      headers: { cookie: adminCookie },
      payload: { adf_ids: [999] },
    });
    expect(missing.statusCode).toBe(400);

    const updated = await updateFederation(second.id, { adf_ids: [ADF_279] });
    expect(updated.adfs.map((adf) => adf.id)).toEqual([ADF_279]);
    expect(first.id).not.toBe(second.id);
  });

  it("retorna 404 per a una federació inexistent", async () => {
    const response = await app.inject({
      method: "PUT",
      url: "/api/federations/999",
      headers: { cookie: adminCookie },
      payload: { nom: "Fantasma" },
    });
    expect(response.statusCode).toBe(404);
    expect(response.json<ErrorBody>().code).toBe("FEDERATION_NOT_FOUND");
  });
});

describe("rol de federació additiu", () => {
  it("s'afegeix i es retira, i és compatible amb el rol propi", async () => {
    const federation = await createFederation("Comarcal", [ADF_278, ADF_279]);
    await addMember(federation.id, COORD_278_ID);

    const user = await me(coord278Cookie);
    expect(user.role).toBe("coordinador");
    expect(user.federation_id).toBe(federation.id);
    expect(user.federation_role).toBe("federacio");
    expect(user.permissions).toContain("manage_federation_announcements");
    expect(user.permissions).toContain("manage_agenda");

    const peer = await me(coord279Cookie);
    expect(peer.federation_id).toBe(federation.id);
    expect(peer.federation_role).toBeNull();
    expect(peer.permissions).not.toContain("manage_federation_announcements");

    const duplicate = await app.inject({
      method: "POST",
      url: `/api/federations/${federation.id}/members`,
      headers: { cookie: adminCookie },
      payload: { user_id: COORD_278_ID },
    });
    expect(duplicate.statusCode).toBe(409);
    expect(duplicate.json<ErrorBody>().code).toBe("FEDERATION_MEMBER_CONFLICT");

    const removed = await app.inject({
      method: "DELETE",
      url: `/api/federations/${federation.id}/members/${COORD_278_ID}`,
      headers: { cookie: adminCookie },
    });
    expect(removed.statusCode).toBe(204);
    const after = await me(coord278Cookie);
    expect(after.federation_id).toBe(federation.id);
    expect(after.federation_role).toBeNull();
    expect(after.permissions).not.toContain("manage_federation_announcements");

    const again = await app.inject({
      method: "DELETE",
      url: `/api/federations/${federation.id}/members/${COORD_278_ID}`,
      headers: { cookie: adminCookie },
    });
    expect(again.statusCode).toBe(404);
    expect(again.json<ErrorBody>().code).toBe("FEDERATION_MEMBER_NOT_FOUND");
  });

  it("exigeix que l'usuari sigui d'una ADF de la federació i que el gestor sigui admin", async () => {
    const federation = await createFederation("Comarcal", [ADF_278]);
    const username280 = addUser280();

    const forbidden = await app.inject({
      method: "POST",
      url: `/api/federations/${federation.id}/members`,
      headers: { cookie: coord279Cookie },
      payload: { user_id: COORD_278_ID },
    });
    expect(forbidden.statusCode).toBe(403);

    const outsider = await loginCookie(app, username280);
    const wrongAdf = await app.inject({
      method: "POST",
      url: `/api/federations/${federation.id}/members`,
      headers: { cookie: adminCookie },
      payload: { user_id: "user-coord-280" },
    });
    expect(wrongAdf.statusCode).toBe(400);
    expect(outsider).toContain("auth_token=");
  });

  it("treure una ADF de la federació retira el rol als seus membres", async () => {
    const federation = await createFederation("Comarcal", [ADF_278, ADF_279]);
    await addMember(federation.id, COORD_278_ID);
    await updateFederation(federation.id, { adf_ids: [ADF_279] });

    const user = await me(coord278Cookie);
    expect(user.federation_id).toBeNull();
    expect(user.federation_role).toBeNull();
    expect(user.permissions).not.toContain("manage_federation_announcements");
  });

  it("canviar un membre a una altra ADF fora de la federació li retira el rol", async () => {
    const federation = await createFederation("Comarcal", [ADF_278, ADF_279]);
    await addMember(federation.id, COORD_278_ID);
    addUser280();

    const sameFederation = await app.inject({
      method: "PUT",
      url: `/api/users/${COORD_278_ID}`,
      headers: { cookie: adminCookie },
      payload: { username: "279/002" },
    });
    expect(sameFederation.statusCode).toBe(200);
    expect((await me(coord278Cookie)).federation_role).toBe("federacio");

    const otherFederation = await app.inject({
      method: "PUT",
      url: `/api/users/${COORD_278_ID}`,
      headers: { cookie: adminCookie },
      payload: { username: "280/002" },
    });
    expect(otherFederation.statusCode).toBe(200);
    const user = await me(coord278Cookie);
    expect(user.federation_id).toBeNull();
    expect(user.federation_role).toBeNull();
    expect(user.permissions).not.toContain("manage_federation_announcements");

    const list = await app.inject({
      method: "GET",
      url: "/api/federations",
      headers: { cookie: adminCookie },
    });
    expect(list.json<FederationWithMembers[]>()[0]?.members).toEqual([]);
  });
});

describe("comunicats de federació", () => {
  async function setup(): Promise<FederationWithMembers> {
    const federation = await createFederation("Comarcal", [ADF_278, ADF_279]);
    await addMember(federation.id, COORD_278_ID);
    return federation;
  }

  it("els llegeixen els membres de la federació i els gestiona el rol o l'admin", async () => {
    const federation = await setup();
    const created = await createAnnouncement(federation.id, coord278Cookie);
    expect(created).toMatchObject({
      federation_id: federation.id,
      titol: "Assemblea comarcal",
      autor: "278/001",
    });

    for (const cookie of [voluntariCookie, coord279Cookie, adminCookie]) {
      const list = await app.inject({
        method: "GET",
        url: `/api/federations/${federation.id}/announcements`,
        headers: { cookie },
      });
      expect(list.statusCode).toBe(200);
      expect(list.json<FederationAnnouncement[]>()).toHaveLength(1);
    }

    const noPermissions = await app.inject({
      method: "POST",
      url: `/api/federations/${federation.id}/announcements`,
      headers: { cookie: coord279Cookie },
      payload: { titol: "No permès", cos: "Text" },
    });
    expect(noPermissions.statusCode).toBe(403);

    const updated = await app.inject({
      method: "PATCH",
      url: `/api/federations/${federation.id}/announcements/${created.id}`,
      headers: { cookie: coord278Cookie },
      payload: { titol: "Assemblea ajornada", cos: "Nova data" },
    });
    expect(updated.statusCode).toBe(200);
    expect(updated.json<FederationAnnouncement>()).toMatchObject({
      titol: "Assemblea ajornada",
      cos: "Nova data",
    });

    const removed = await app.inject({
      method: "DELETE",
      url: `/api/federations/${federation.id}/announcements/${created.id}`,
      headers: { cookie: coord278Cookie },
    });
    expect(removed.statusCode).toBe(204);
    const empty = await app.inject({
      method: "GET",
      url: `/api/federations/${federation.id}/announcements`,
      headers: { cookie: voluntariCookie },
    });
    expect(empty.json<FederationAnnouncement[]>()).toEqual([]);

    const adminCreated = await createAnnouncement(federation.id, adminCookie, "Avis admin");
    expect(adminCreated.autor).toBe("admin");

    const invalid = await app.inject({
      method: "POST",
      url: `/api/federations/${federation.id}/announcements`,
      headers: { cookie: coord278Cookie },
      payload: { titol: "   ", cos: "Text" },
    });
    expect(invalid.statusCode).toBe(400);

    const missing = await app.inject({
      method: "POST",
      url: "/api/federations/999/announcements",
      headers: { cookie: adminCookie },
      payload: { titol: "Avis", cos: "Text" },
    });
    expect(missing.statusCode).toBe(404);
    expect(missing.json<ErrorBody>().code).toBe("FEDERATION_NOT_FOUND");
  });

  it("aïlla els comunicats entre federacions", async () => {
    const federationA = await setup();
    const announcementA = await createAnnouncement(federationA.id, coord278Cookie);

    const username280 = addUser280();
    const federationB = await createFederation("Comarcal B", [280]);
    await addMember(federationB.id, "user-coord-280");
    const coord280Cookie = await loginCookie(app, username280);
    const announcementB = await createAnnouncement(federationB.id, coord280Cookie, "Avis B");

    const readOther = await app.inject({
      method: "GET",
      url: `/api/federations/${federationA.id}/announcements`,
      headers: { cookie: coord280Cookie },
    });
    expect(readOther.statusCode).toBe(403);
    expect(readOther.json<ErrorBody>().code).toBe("FEDERATION_FORBIDDEN");

    const patchOther = await app.inject({
      method: "PATCH",
      url: `/api/federations/${federationA.id}/announcements/${announcementA.id}`,
      headers: { cookie: coord280Cookie },
      payload: { titol: "Segrestat" },
    });
    expect(patchOther.statusCode).toBe(403);

    const crossId = await app.inject({
      method: "PATCH",
      url: `/api/federations/${federationA.id}/announcements/${announcementB.id}`,
      headers: { cookie: coord278Cookie },
      payload: { titol: "Creuat" },
    });
    expect(crossId.statusCode).toBe(404);
    expect(crossId.json<ErrorBody>().code).toBe("COMUNICAT_NOT_FOUND");

    const anonymous = await app.inject({
      method: "GET",
      url: `/api/federations/${federationA.id}/announcements`,
    });
    expect(anonymous.statusCode).toBe(401);

    const ownList = await app.inject({
      method: "GET",
      url: `/api/federations/${federationB.id}/announcements`,
      headers: { cookie: coord280Cookie },
    });
    expect(ownList.statusCode).toBe(200);
    expect(ownList.json<FederationAnnouncement[]>().map((item) => item.id)).toEqual([
      announcementB.id,
    ]);
  });

  it("audita les mutacions de federació i comunicats", async () => {
    const federation = await createFederation("Comarcal", [ADF_278]);
    await addMember(federation.id, COORD_278_ID);
    const cookie = await loginCookie(app, "278/001");
    const announcement = await createAnnouncement(federation.id, cookie);
    await app.inject({
      method: "PATCH",
      url: `/api/federations/${federation.id}/announcements/${announcement.id}`,
      headers: { cookie },
      payload: { titol: "Editat" },
    });
    await app.inject({
      method: "DELETE",
      url: `/api/federations/${federation.id}/announcements/${announcement.id}`,
      headers: { cookie },
    });

    const rows = db
      .select({ entity: auditLog.entity, action: auditLog.action })
      .from(auditLog)
      .all();
    for (const expected of [
      { entity: "federacio", action: "federacio.create" },
      { entity: "federacio", action: "federacio.update" },
      { entity: "federacio", action: "federacio.member_add" },
      { entity: "comunicat", action: "comunicat.create" },
      { entity: "comunicat", action: "comunicat.update" },
      { entity: "comunicat", action: "comunicat.delete" },
    ]) {
      expect(rows).toContainEqual(expected);
    }
  });
});

describe("lectura federada", () => {
  it("l'agenda d'una altra ADF només mostra esdeveniments compartits", async () => {
    const federation = await createFederation("Comarcal", [ADF_278, ADF_279]);
    await addMember(federation.id, COORD_278_ID);
    seedEvent("priv-278", ADF_278, "ADF_PRIVADA");
    seedEvent("shared-278", ADF_278, "TOTES_ADFS");
    seedEvent("priv-279", ADF_279, "ADF_PRIVADA");
    seedEvent("shared-279", ADF_279, "TOTES_ADFS");

    const otherAdf = await app.inject({
      method: "GET",
      url: `/api/agenda?adf=${ADF_279}&des_de=${FROM}&fins_a=${TO}`,
      headers: { cookie: coord278Cookie },
    });
    expect(otherAdf.statusCode).toBe(200);
    expect(
      otherAdf
        .json<AgendaEvent[]>()
        .map((event) => event.id)
        .sort(),
    ).toEqual(["shared-278", "shared-279"]);

    const ownAdf = await app.inject({
      method: "GET",
      url: `/api/agenda?adf=${ADF_278}&des_de=${FROM}&fins_a=${TO}`,
      headers: { cookie: coord278Cookie },
    });
    expect(
      ownAdf
        .json<AgendaEvent[]>()
        .map((event) => event.id)
        .sort(),
    ).toEqual(["priv-278", "shared-278", "shared-279"]);
  });

  it("exigeix el rol de federació per a una altra ADF i queda dins la seva federació", async () => {
    const federation = await createFederation("Comarcal", [ADF_278, ADF_279]);
    await addMember(federation.id, COORD_278_ID);
    addUser280();

    const peer = await app.inject({
      method: "GET",
      url: `/api/agenda?adf=${ADF_278}&des_de=${FROM}&fins_a=${TO}`,
      headers: { cookie: coord279Cookie },
    });
    expect(peer.statusCode).toBe(403);

    const outside = await app.inject({
      method: "GET",
      url: `/api/agenda?adf=${ADF_279}&des_de=${FROM}&fins_a=${TO}`,
      headers: { cookie: voluntariCookie },
    });
    expect(outside.statusCode).toBe(403);

    const otherFederation = await app.inject({
      method: "GET",
      url: `/api/agenda?adf=280&des_de=${FROM}&fins_a=${TO}`,
      headers: { cookie: coord278Cookie },
    });
    expect(otherFederation.statusCode).toBe(403);
  });

  it("el rol de federació no pot mutar l'agenda d'una altra ADF", async () => {
    const federation = await createFederation("Comarcal", [ADF_278, ADF_279]);
    await addMember(federation.id, COORD_278_ID);

    const response = await app.inject({
      method: "POST",
      url: `/api/agenda?adf=${ADF_279}`,
      headers: { cookie: coord278Cookie },
      payload: {
        adf_id: ADF_279,
        titol: "No permesa",
        tipus: "assemblea",
        inici: "2026-12-10T09:00:00.000Z",
        fi: "2026-12-10T10:00:00.000Z",
      },
    });
    expect(response.statusCode).toBe(403);
  });

  it("les incidències d'una altra ADF no mostren les privades", async () => {
    const federation = await createFederation("Comarcal", [ADF_278, ADF_279]);
    await addMember(federation.id, COORD_278_ID);
    for (const [id, visibilitat] of [
      ["inc-public-279", "PUBLICA"],
      ["inc-shared-279", "TOTES_ADFS"],
      ["inc-private-279", "ADF_PRIVADA"],
    ] as const) {
      db.insert(incidencies)
        .values({
          id,
          titol: `Incidència ${id}`,
          tipus: "ALTRE",
          adf_id: ADF_279,
          lat: 41.6,
          lon: 1.6,
          visibilitat,
        })
        .run();
    }

    const response = await app.inject({
      method: "GET",
      url: `/api/incidencies?adf=${ADF_279}`,
      headers: { cookie: coord278Cookie },
    });
    expect(response.statusCode).toBe(200);
    expect(
      response
        .json<{ features: Array<{ id: string }> }>()
        .features.map((feature) => feature.id)
        .sort(),
    ).toEqual(["inc-public-279", "inc-shared-279"]);
  });
});
