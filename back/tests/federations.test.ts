import fs from "node:fs";
import type { FastifyInstance } from "fastify";
import { and, eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import type { AgendaEvent } from "@territoriadf/contracts/agenda";
import type {
  FederationAnnouncement,
  FederationWithMembers,
} from "@territoriadf/contracts/federations";
import type { SessionUser } from "@territoriadf/contracts/users";
import { db } from "../src/db/index.js";
import { agendaEvents, auditLog, incidencies } from "../src/db/schema.js";
import { createTestApp, loginCookie } from "./helpers/app.js";
import { attachmentFilePath } from "../src/services/federationAttachmentStore.js";
import { createTelegramBot } from "./helpers/telegram.js";
import type { ErrorBody } from "./helpers/types.js";
import {
  ADF_278,
  ADF_279,
  COORD_278_ID,
  VOL_278_ID,
  createAdf,
  createUser,
  resetWorld,
} from "./helpers/db.js";

let app: FastifyInstance;
let notifyAdf: ReturnType<typeof vi.fn<(adfId: number, text: string) => Promise<void>>>;
let adminCookie: string;
let coord278Cookie: string;
let coord279Cookie: string;
let voluntariCookie: string;

const FROM = "2026-12-01T00:00:00.000Z";
const TO = "2026-12-31T23:59:59.999Z";

function seedEvent(
  id: string,
  adfId: number,
  visibilitat: AgendaEvent["visibilitat"],
  federationId: number | null = null,
): void {
  db.insert(agendaEvents)
    .values({
      id,
      adf_id: adfId,
      federation_id: federationId,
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
  adfIds: number[] | null = [ADF_278],
): Promise<FederationAnnouncement> {
  const response = await app.inject({
    method: "POST",
    url: `/api/federations/${federationId}/announcements`,
    headers: { cookie },
    payload: { titol, cos: "Text del comunicat", adf_ids: adfIds },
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
  notifyAdf = vi.fn(async () => {});
  app = await createTestApp({
    services: { notifier: { notifyAdmins: async () => {}, notifyAdf } },
  });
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
  notifyAdf.mockClear();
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
    expect(after.json<{ federation: null; unread_announcements: number }>()).toEqual({
      federation: null,
      unread_announcements: 0,
    });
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

  it("crea una federació amb ADFs i rebutja conflictes o ADFs inexistents", async () => {
    const created = await app.inject({
      method: "POST",
      url: "/api/federations",
      headers: { cookie: adminCookie },
      payload: { nom: "Comarcal", adf_ids: [ADF_278] },
    });
    expect(created.statusCode).toBe(201);
    expect(created.json<FederationWithMembers>().adfs.map((adf) => adf.id)).toEqual([ADF_278]);

    const conflict = await app.inject({
      method: "POST",
      url: "/api/federations",
      headers: { cookie: adminCookie },
      payload: { nom: "Altra", adf_ids: [ADF_278] },
    });
    expect(conflict.statusCode).toBe(409);
    expect(conflict.json<ErrorBody>().code).toBe("FEDERATION_ADF_CONFLICT");

    const missing = await app.inject({
      method: "POST",
      url: "/api/federations",
      headers: { cookie: adminCookie },
      payload: { nom: "Altra", adf_ids: [999] },
    });
    expect(missing.statusCode).toBe(400);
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

    const users = await app.inject({
      method: "GET",
      url: "/api/users",
      headers: { cookie: adminCookie },
    });
    expect(users.statusCode).toBe(200);
    expect(users.json<Array<{ username: string; federation_nom: string | null }>>()).toContainEqual(
      expect.objectContaining({ username: "278/001", federation_nom: "Comarcal" }),
    );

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

  it("un voluntari amb rol de federació gestiona comunicats i agenda com un coordinador", async () => {
    const federation = await createFederation("Comarcal", [ADF_278, ADF_279]);
    await addMember(federation.id, VOL_278_ID);

    const user = await me(voluntariCookie);
    expect(user.role).toBe("voluntari");
    expect(user.federation_id).toBe(federation.id);
    expect(user.federation_role).toBe("federacio");
    expect(user.permissions).toEqual(
      expect.arrayContaining(["manage_federation_announcements", "manage_federation_agenda"]),
    );
    expect(user.permissions).not.toContain("manage_agenda");

    const general = await createAnnouncement(federation.id, voluntariCookie, "General voluntari");
    const targeted = await createAnnouncement(federation.id, voluntariCookie, "Per a 279", [
      ADF_279,
    ]);
    const list = await app.inject({
      method: "GET",
      url: `/api/federations/${federation.id}/announcements`,
      headers: { cookie: voluntariCookie },
    });
    expect(
      list
        .json<FederationAnnouncement[]>()
        .map((item) => item.id)
        .sort(),
    ).toEqual([general.id, targeted.id].sort());

    const updated = await app.inject({
      method: "PATCH",
      url: `/api/federations/${federation.id}/announcements/${general.id}`,
      headers: { cookie: voluntariCookie },
      payload: { titol: "General editat" },
    });
    expect(updated.statusCode).toBe(200);
    expect(updated.json<FederationAnnouncement>().titol).toBe("General editat");
    const removed = await app.inject({
      method: "DELETE",
      url: `/api/federations/${federation.id}/announcements/${targeted.id}`,
      headers: { cookie: voluntariCookie },
    });
    expect(removed.statusCode).toBe(204);

    seedEvent("fed-279", ADF_279, "FEDERACIO", federation.id);
    const editPeer = await app.inject({
      method: "PATCH",
      url: `/api/agenda/fed-279?adf=${ADF_278}`,
      headers: { cookie: voluntariCookie },
      payload: { titol: "Assemblea de federació editada" },
    });
    expect(editPeer.statusCode).toBe(200);
    expect(editPeer.json<AgendaEvent>()).toMatchObject({
      titol: "Assemblea de federació editada",
      federation_id: federation.id,
    });

    const created = await app.inject({
      method: "POST",
      url: `/api/agenda?adf=${ADF_278}`,
      headers: { cookie: voluntariCookie },
      payload: {
        titol: "Nova de federació",
        tipus: "assemblea",
        inici: "2026-12-20T09:00:00.000Z",
        fi: "2026-12-20T11:00:00.000Z",
        visibilitat: "FEDERACIO",
      },
    });
    expect(created.statusCode).toBe(201);
    const eventId = created.json<AgendaEvent>().id;
    const deleteOwn = await app.inject({
      method: "DELETE",
      url: `/api/agenda/${eventId}?adf=${ADF_278}`,
      headers: { cookie: voluntariCookie },
    });
    expect(deleteOwn.statusCode).toBe(204);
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
    const created = await createAnnouncement(federation.id, coord278Cookie, "Assemblea comarcal", [
      ADF_278,
      ADF_279,
    ]);
    expect(created).toMatchObject({
      federation_id: federation.id,
      titol: "Assemblea comarcal",
      autor: "278/001",
      adfs: [
        { id: ADF_278, nom: "ADF Prova 278" },
        { id: ADF_279, nom: "ADF Prova 279" },
      ],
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
      payload: { titol: "No permès", cos: "Text", adf_ids: [ADF_278] },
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
      payload: { titol: "Avis", cos: "Text", adf_ids: [ADF_278] },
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
    const announcementB = await createAnnouncement(federationB.id, coord280Cookie, "Avis B", [280]);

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

  it("filtra els comunicats destinats a una ADF segons qui mira", async () => {
    const federation = await setup();
    const for278 = await createAnnouncement(federation.id, coord278Cookie, "Per a 278", [ADF_278]);
    const for279 = await createAnnouncement(federation.id, coord278Cookie, "Per a 279", [ADF_279]);
    const both = await createAnnouncement(federation.id, coord278Cookie, "Per a totes dues", [
      ADF_278,
      ADF_279,
    ]);
    const general = await createAnnouncement(
      federation.id,
      coord278Cookie,
      "Per a tota la federació",
      null,
    );
    expect(for278).toMatchObject({ all_adfs: false });
    expect(general).toMatchObject({ all_adfs: true });
    expect(for278.adfs).toEqual([{ id: ADF_278, nom: "ADF Prova 278" }]);
    expect(both.adfs).toEqual([
      { id: ADF_278, nom: "ADF Prova 278" },
      { id: ADF_279, nom: "ADF Prova 279" },
    ]);
    expect(general.adfs).toEqual([
      { id: ADF_278, nom: "ADF Prova 278" },
      { id: ADF_279, nom: "ADF Prova 279" },
    ]);

    async function ids(cookie: string): Promise<string[]> {
      const response = await app.inject({
        method: "GET",
        url: `/api/federations/${federation.id}/announcements`,
        headers: { cookie },
      });
      expect(response.statusCode).toBe(200);
      return response
        .json<FederationAnnouncement[]>()
        .map((item) => item.id)
        .sort();
    }

    // Un voluntari o coordinador sense rol de federació veu les seves i les generals.
    expect(await ids(voluntariCookie)).toEqual([for278.id, both.id, general.id].sort());
    expect(await ids(coord279Cookie)).toEqual([for279.id, both.id, general.id].sort());
    // El rol de federació i l'admin els veuen tots.
    expect(await ids(coord278Cookie)).toEqual([for278.id, for279.id, both.id, general.id].sort());
    expect(await ids(adminCookie)).toEqual([for278.id, for279.id, both.id, general.id].sort());

    // Cal com a mínim una ADF destinatària i totes han de ser de la federació.
    const noTargets = await app.inject({
      method: "POST",
      url: `/api/federations/${federation.id}/announcements`,
      headers: { cookie: coord278Cookie },
      payload: { titol: "Sense ADF", cos: "Text", adf_ids: [] },
    });
    expect(noTargets.statusCode).toBe(400);

    const invalidCreate = await app.inject({
      method: "POST",
      url: `/api/federations/${federation.id}/announcements`,
      headers: { cookie: coord278Cookie },
      payload: { titol: "Fora", cos: "Text", adf_ids: [280] },
    });
    expect(invalidCreate.statusCode).toBe(400);

    const invalidUpdate = await app.inject({
      method: "PATCH",
      url: `/api/federations/${federation.id}/announcements/${for278.id}`,
      headers: { cookie: coord278Cookie },
      payload: { adf_ids: [280] },
    });
    expect(invalidUpdate.statusCode).toBe(400);

    const retarget = await app.inject({
      method: "PATCH",
      url: `/api/federations/${federation.id}/announcements/${for278.id}`,
      headers: { cookie: coord278Cookie },
      payload: { adf_ids: [ADF_279] },
    });
    expect(retarget.statusCode).toBe(200);
    expect(retarget.json<FederationAnnouncement>().adfs).toEqual([
      { id: ADF_279, nom: "ADF Prova 279" },
    ]);
    expect(await ids(voluntariCookie)).toEqual([both.id, general.id].sort());
    expect(await ids(coord279Cookie)).toEqual([for278.id, for279.id, both.id, general.id].sort());

    const expand = await app.inject({
      method: "PATCH",
      url: `/api/federations/${federation.id}/announcements/${for278.id}`,
      headers: { cookie: coord278Cookie },
      payload: { adf_ids: [ADF_278, ADF_279] },
    });
    expect(expand.statusCode).toBe(200);
    expect(expand.json<FederationAnnouncement>().adfs.map((adf) => adf.id)).toEqual([
      ADF_278,
      ADF_279,
    ]);
    expect(await ids(voluntariCookie)).toEqual([for278.id, both.id, general.id].sort());

    const backToAll = await app.inject({
      method: "PATCH",
      url: `/api/federations/${federation.id}/announcements/${for278.id}`,
      headers: { cookie: coord278Cookie },
      payload: { adf_ids: null },
    });
    expect(backToAll.statusCode).toBe(200);
    expect(backToAll.json<FederationAnnouncement>()).toMatchObject({ all_adfs: true });
    expect(backToAll.json<FederationAnnouncement>().adfs.map((adf) => adf.id)).toEqual([
      ADF_278,
      ADF_279,
    ]);
    expect(await ids(voluntariCookie)).toEqual([for278.id, both.id, general.id].sort());
  });

  it("per defecte envia a totes les ADFs de la federació, i només a les seves", async () => {
    const federation = await setup();
    addUser280();
    const federationB = await createFederation("Comarcal B", [280]);
    expect(federationB.adfs.map((adf) => adf.id)).toEqual([280]);

    // Sense `adf_ids` el comunicat va a totes les ADFs de la federació.
    const response = await app.inject({
      method: "POST",
      url: `/api/federations/${federation.id}/announcements`,
      headers: { cookie: coord278Cookie },
      payload: { titol: "General per defecte", cos: "Text" },
    });
    expect(response.statusCode).toBe(201);
    const general = response.json<FederationAnnouncement>();
    expect(general.all_adfs).toBe(true);
    expect(general.adfs.map((adf) => adf.id)).toEqual([ADF_278, ADF_279]);

    // Una ADF nova a la federació també el veu; una d'una altra federació no.
    createAdf(281);
    createUser({ id: "user-vol-281", username: "281/001", role: "voluntari", adfId: 281 });
    await updateFederation(federation.id, { adf_ids: [ADF_278, ADF_279, 281] });
    const newAdfCookie = await loginCookie(app, "281/001");
    const list = await app.inject({
      method: "GET",
      url: `/api/federations/${federation.id}/announcements`,
      headers: { cookie: newAdfCookie },
    });
    expect(list.statusCode).toBe(200);
    expect(list.json<FederationAnnouncement[]>().map((item) => item.id)).toEqual([general.id]);
    expect(list.json<FederationAnnouncement[]>()[0]?.adfs.map((adf) => adf.id)).toEqual([
      ADF_278,
      ADF_279,
      281,
    ]);

    // Enviar a una ADF d'una altra federació o sense federació no es permet.
    const foreign = await app.inject({
      method: "POST",
      url: `/api/federations/${federation.id}/announcements`,
      headers: { cookie: coord278Cookie },
      payload: { titol: "Fora", cos: "Text", adf_ids: [280] },
    });
    expect(foreign.statusCode).toBe(400);
    createAdf(282);
    const noFederation = await app.inject({
      method: "POST",
      url: `/api/federations/${federation.id}/announcements`,
      headers: { cookie: coord278Cookie },
      payload: { titol: "Fora", cos: "Text", adf_ids: [282] },
    });
    expect(noFederation.statusCode).toBe(400);
  });

  it("treure una ADF de la federació la treu dels comunicats i esborra els que es queden sense ADF", async () => {
    const federation = await setup();
    const only278 = await createAnnouncement(federation.id, coord278Cookie, "Per a 278", [ADF_278]);
    await createAnnouncement(federation.id, coord278Cookie, "Per a 279", [ADF_279]);
    const both = await createAnnouncement(federation.id, coord278Cookie, "Per a les dues", [
      ADF_278,
      ADF_279,
    ]);
    const general = await createAnnouncement(federation.id, coord278Cookie, "Per a totes", null);
    await updateFederation(federation.id, { adf_ids: [ADF_278] });

    const list = await app.inject({
      method: "GET",
      url: `/api/federations/${federation.id}/announcements`,
      headers: { cookie: adminCookie },
    });
    const remaining = list.json<FederationAnnouncement[]>();
    expect(remaining.map((item) => item.id).sort()).toEqual(
      [only278.id, both.id, general.id].sort(),
    );
    expect(remaining.find((item) => item.id === both.id)?.adfs.map((adf) => adf.id)).toEqual([
      ADF_278,
    ]);
    expect(remaining.find((item) => item.id === general.id)).toMatchObject({ all_adfs: true });
    expect(remaining.find((item) => item.id === general.id)?.adfs.map((adf) => adf.id)).toEqual([
      ADF_278,
    ]);
  });

  it("marca comunicats com a llegits i compta els nous de cada usuari", async () => {
    const federation = await setup();
    const created = await createAnnouncement(federation.id, coord278Cookie);
    // Qui l'escriu ja consta com a lector.
    expect(created).toMatchObject({ read_count: 1 });
    expect(created.read_at).not.toBeNull();

    async function unread(cookie: string): Promise<number> {
      const response = await app.inject({
        method: "GET",
        url: "/api/federation",
        headers: { cookie },
      });
      expect(response.statusCode).toBe(200);
      return response.json<{ unread_announcements: number }>().unread_announcements;
    }
    async function list(cookie: string): Promise<FederationAnnouncement[]> {
      const response = await app.inject({
        method: "GET",
        url: `/api/federations/${federation.id}/announcements`,
        headers: { cookie },
      });
      expect(response.statusCode).toBe(200);
      return response.json<FederationAnnouncement[]>();
    }

    expect(await unread(voluntariCookie)).toBe(1);
    const first = (await list(voluntariCookie))[0];
    expect(first).toMatchObject({ read_at: null, read_count: 1 });

    const mark = await app.inject({
      method: "POST",
      url: `/api/federations/${federation.id}/announcements/${created.id}/read`,
      headers: { cookie: voluntariCookie },
    });
    expect(mark.statusCode).toBe(204);
    expect(await unread(voluntariCookie)).toBe(0);
    const afterRead = (await list(voluntariCookie))[0];
    expect(afterRead?.read_at).not.toBeNull();
    expect(afterRead?.read_count).toBe(2);

    // Marcar-lo dues vegades no duplica el comptador.
    await app.inject({
      method: "POST",
      url: `/api/federations/${federation.id}/announcements/${created.id}/read`,
      headers: { cookie: voluntariCookie },
    });
    expect((await list(coord278Cookie))[0]?.read_count).toBe(2);
    // Cada usuari té el seu propi comptador de nous i només veu les de la seva ADF.
    expect(await unread(coord279Cookie)).toBe(0);

    const targeted = await createAnnouncement(federation.id, coord278Cookie, "Per a 279", [
      ADF_279,
    ]);
    const hidden = await app.inject({
      method: "POST",
      url: `/api/federations/${federation.id}/announcements/${targeted.id}/read`,
      headers: { cookie: voluntariCookie },
    });
    expect(hidden.statusCode).toBe(404);
    expect(await unread(voluntariCookie)).toBe(0);
    expect(await unread(coord279Cookie)).toBe(1);

    // «Marca-ho tot com a llegit» només marca els comunicats que aquell usuari veu.
    await createAnnouncement(federation.id, coord278Cookie, "Per a 278", [ADF_278]);
    expect(await unread(voluntariCookie)).toBe(1);
    const bulk = await app.inject({
      method: "POST",
      url: `/api/federations/${federation.id}/announcements/read-all`,
      headers: { cookie: coord279Cookie },
    });
    expect(bulk.statusCode).toBe(204);
    expect(await unread(coord279Cookie)).toBe(0);
    expect((await list(coord279Cookie)).every((item) => item.read_at !== null)).toBe(true);
    expect(await unread(voluntariCookie)).toBe(1);
    const anonymous = await app.inject({
      method: "POST",
      url: `/api/federations/${federation.id}/announcements/read-all`,
    });
    expect(anonymous.statusCode).toBe(401);
  });

  it("compta els usuaris de cada ADF destinatària que han llegit el comunicat", async () => {
    const federation = await setup();
    async function markRead(cookie: string, id: string): Promise<void> {
      const response = await app.inject({
        method: "POST",
        url: `/api/federations/${federation.id}/announcements/${id}/read`,
        headers: { cookie },
      });
      expect(response.statusCode).toBe(204);
    }
    async function list(): Promise<FederationAnnouncement[]> {
      const response = await app.inject({
        method: "GET",
        url: `/api/federations/${federation.id}/announcements`,
        headers: { cookie: coord278Cookie },
      });
      expect(response.statusCode).toBe(200);
      return response.json<FederationAnnouncement[]>();
    }

    const general = await createAnnouncement(
      federation.id,
      coord278Cookie,
      "Per a tota la federació",
      null,
    );
    // Qui l'escriu (278) ja consta com a lector; a 278 hi ha dos usuaris.
    expect(general.adf_reads).toEqual([
      { adf_id: ADF_278, read_count: 1, user_count: 2 },
      { adf_id: ADF_279, read_count: 0, user_count: 1 },
    ]);

    await markRead(voluntariCookie, general.id);
    await markRead(coord279Cookie, general.id);
    expect((await list())[0]?.adf_reads).toEqual([
      { adf_id: ADF_278, read_count: 2, user_count: 2 },
      { adf_id: ADF_279, read_count: 1, user_count: 1 },
    ]);

    // Un comunicat destinat només a 279: el lector de 278 no compta fins que algú de 279 el llegeix.
    const for279 = await createAnnouncement(federation.id, coord278Cookie, "Només 279", [ADF_279]);
    expect(for279.adf_reads).toEqual([{ adf_id: ADF_279, read_count: 0, user_count: 1 }]);
    await markRead(coord279Cookie, for279.id);
    expect((await list()).find((item) => item.id === for279.id)?.adf_reads).toEqual([
      { adf_id: ADF_279, read_count: 1, user_count: 1 },
    ]);
  });

  it("crea i edita un comunicat amb l'adjunt a la mateixa petició", async () => {
    const federation = await setup();
    const pdf = Buffer.from("%PDF-1.4\ncontingut del cartell");
    const response = await app.inject({
      method: "POST",
      url: `/api/federations/${federation.id}/announcements`,
      headers: { cookie: coord278Cookie },
      payload: {
        titol: "Amb adjunt",
        cos: "Text del comunicat",
        adf_ids: [ADF_278],
        attachment: {
          filename: "cartell.pdf",
          mime_type: "application/pdf",
          data_base64: pdf.toString("base64"),
        },
      },
    });
    expect(response.statusCode).toBe(201);
    const created = response.json<FederationAnnouncement>();
    expect(created.attachment).toMatchObject({
      filename: "cartell.pdf",
      mime_type: "application/pdf",
      size: pdf.length,
    });

    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);
    const updated = await app.inject({
      method: "PATCH",
      url: `/api/federations/${federation.id}/announcements/${created.id}`,
      headers: { cookie: coord278Cookie },
      payload: {
        titol: "Amb adjunt nou",
        attachment: {
          filename: "imatge.png",
          mime_type: "image/png",
          data_base64: png.toString("base64"),
        },
      },
    });
    expect(updated.statusCode).toBe(200);
    expect(updated.json<FederationAnnouncement>()).toMatchObject({
      titol: "Amb adjunt nou",
      attachment: { filename: "imatge.png", mime_type: "image/png", size: png.length },
    });

    // Un adjunt invàlid no crea ni modifica el comunicat.
    const invalid = await app.inject({
      method: "POST",
      url: `/api/federations/${federation.id}/announcements`,
      headers: { cookie: coord278Cookie },
      payload: {
        titol: "No ha de quedar",
        cos: "Text",
        adf_ids: [ADF_278],
        attachment: {
          filename: "fals.pdf",
          mime_type: "application/pdf",
          data_base64: Buffer.from("aixo no es un pdf").toString("base64"),
        },
      },
    });
    expect(invalid.statusCode).toBe(400);
    const list = await app.inject({
      method: "GET",
      url: `/api/federations/${federation.id}/announcements`,
      headers: { cookie: coord278Cookie },
    });
    expect(list.json<FederationAnnouncement[]>().map((item) => item.titol)).toEqual([
      "Amb adjunt nou",
    ]);

    const invalidPatch = await app.inject({
      method: "PATCH",
      url: `/api/federations/${federation.id}/announcements/${created.id}`,
      headers: { cookie: coord278Cookie },
      payload: {
        titol: "Tampoc no ha de quedar",
        attachment: {
          filename: "fals.pdf",
          mime_type: "application/pdf",
          data_base64: Buffer.from("aixo no es un pdf").toString("base64"),
        },
      },
    });
    expect(invalidPatch.statusCode).toBe(400);
    const after = await app.inject({
      method: "GET",
      url: `/api/federations/${federation.id}/announcements`,
      headers: { cookie: coord278Cookie },
    });
    expect(after.json<FederationAnnouncement[]>()[0]?.titol).toBe("Amb adjunt nou");
  });

  it("puja, descarrega, substitueix i esborra l'adjunt d'un comunicat", async () => {
    const federation = await setup();
    const announcement = await createAnnouncement(federation.id, coord278Cookie);
    expect(announcement.attachment).toBeNull();
    const pdf = Buffer.from("%PDF-1.4\ncontingut del cartell");
    const url = `/api/federations/${federation.id}/announcements/${announcement.id}/attachment`;

    const upload = await app.inject({
      method: "PUT",
      url,
      headers: { cookie: coord278Cookie },
      payload: {
        filename: "cartell.pdf",
        mime_type: "application/pdf",
        data_base64: pdf.toString("base64"),
      },
    });
    expect(upload.statusCode).toBe(200);
    const uploaded = upload.json<FederationAnnouncement>().attachment;
    expect(uploaded).toMatchObject({
      filename: "cartell.pdf",
      mime_type: "application/pdf",
      size: pdf.length,
    });
    expect(typeof uploaded?.uploaded_at).toBe("string");
    expect(fs.readFileSync(attachmentFilePath(announcement.id)).equals(pdf)).toBe(true);

    const download = await app.inject({ method: "GET", url, headers: { cookie: voluntariCookie } });
    expect(download.statusCode).toBe(200);
    expect(download.headers["content-type"]).toBe("application/pdf");
    expect(download.headers["content-disposition"]).toContain('filename="cartell.pdf"');
    expect(download.rawPayload.equals(pdf)).toBe(true);

    const list = await app.inject({
      method: "GET",
      url: `/api/federations/${federation.id}/announcements`,
      headers: { cookie: voluntariCookie },
    });
    expect(list.json<FederationAnnouncement[]>()[0]?.attachment?.filename).toBe("cartell.pdf");

    // Un altre usuari de la federació que no gestiona no pot canviar l'adjunt.
    const forbidden = await app.inject({
      method: "PUT",
      url,
      headers: { cookie: coord279Cookie },
      payload: {
        filename: "altre.pdf",
        mime_type: "application/pdf",
        data_base64: pdf.toString("base64"),
      },
    });
    expect(forbidden.statusCode).toBe(403);

    // Contingut que no correspon al tipus declarat.
    const fake = await app.inject({
      method: "PUT",
      url,
      headers: { cookie: coord278Cookie },
      payload: {
        filename: "fals.pdf",
        mime_type: "application/pdf",
        data_base64: Buffer.from("aixo no es un pdf").toString("base64"),
      },
    });
    expect(fake.statusCode).toBe(400);

    // Un comunicat destinat a una altra ADF no deixa veure l'adjunt.
    const targeted = await createAnnouncement(federation.id, coord278Cookie, "Per a 279", [
      ADF_279,
    ]);
    const targetedUrl = `/api/federations/${federation.id}/announcements/${targeted.id}/attachment`;
    await app.inject({
      method: "PUT",
      url: targetedUrl,
      headers: { cookie: coord278Cookie },
      payload: {
        filename: "imatge.png",
        mime_type: "image/png",
        data_base64: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]).toString(
          "base64",
        ),
      },
    });
    const hidden = await app.inject({
      method: "GET",
      url: targetedUrl,
      headers: { cookie: voluntariCookie },
    });
    expect(hidden.statusCode).toBe(404);

    const removed = await app.inject({
      method: "DELETE",
      url,
      headers: { cookie: coord278Cookie },
    });
    expect(removed.statusCode).toBe(204);
    expect(fs.existsSync(attachmentFilePath(announcement.id))).toBe(false);
    const missing = await app.inject({ method: "GET", url, headers: { cookie: voluntariCookie } });
    expect(missing.statusCode).toBe(404);
    expect(missing.json<ErrorBody>().code).toBe("ATTACHMENT_NOT_FOUND");
  });

  it("avisa per Telegram els grups de les ADFs de la federació", async () => {
    const federation = await setup();
    createTelegramBot();
    createTelegramBot({
      id: "bot-2",
      adf_id: ADF_279,
      bot_id: 556,
      bot_username: "bot_279",
      chat_id: 778,
      webhook_secret: "secret-2",
    });

    const created = await createAnnouncement(
      federation.id,
      coord278Cookie,
      "Assemblea <important>",
      [ADF_278, ADF_279],
    );
    expect(notifyAdf.mock.calls.map(([adfId]) => adfId).sort()).toEqual([ADF_278, ADF_279]);
    const text = notifyAdf.mock.calls[0]?.[1] ?? "";
    expect(text).toContain("Comunicat de federació");
    expect(text).toContain("Assemblea &lt;important&gt;");
    expect(text).toContain("Comarcal");
    // Cada grup rep un enllaç amb la seva ADF per obrir el comunicat.
    expect(text).toContain(`adf=${ADF_278}&amp;comunicat=${created.id}`);
    expect(text).toContain('<a href="');
    const textFor279 = notifyAdf.mock.calls.find(([adfId]) => adfId === ADF_279)?.[1] ?? "";
    expect(textFor279).toContain(`adf=${ADF_279}&amp;comunicat=${created.id}`);

    notifyAdf.mockClear();
    const targeted = await createAnnouncement(federation.id, coord278Cookie, "Només 279", [
      ADF_279,
    ]);
    expect(notifyAdf.mock.calls.map(([adfId]) => adfId)).toEqual([ADF_279]);
    expect(notifyAdf.mock.calls[0]?.[1]).toContain("Per a ADF Prova 279");

    notifyAdf.mockClear();
    const general = await createAnnouncement(
      federation.id,
      coord278Cookie,
      "Per a tota la federació",
      null,
    );
    expect(notifyAdf.mock.calls.map(([adfId]) => adfId).sort()).toEqual([ADF_278, ADF_279]);
    expect(notifyAdf.mock.calls[0]?.[1]).toContain("Per a totes les ADFs de la federació");

    // Passar de totes les ADFs a una de concreta avisa; repetir-ho no.
    notifyAdf.mockClear();
    const narrowed = await app.inject({
      method: "PATCH",
      url: `/api/federations/${federation.id}/announcements/${general.id}`,
      headers: { cookie: coord278Cookie },
      payload: { adf_ids: [ADF_278] },
    });
    expect(narrowed.statusCode).toBe(200);
    expect(narrowed.json<FederationAnnouncement>().all_adfs).toBe(false);
    expect(notifyAdf.mock.calls.map(([adfId]) => adfId)).toEqual([ADF_278]);
    notifyAdf.mockClear();
    await app.inject({
      method: "PATCH",
      url: `/api/federations/${federation.id}/announcements/${general.id}`,
      headers: { cookie: coord278Cookie },
      payload: { adf_ids: [ADF_278] },
    });
    expect(notifyAdf).not.toHaveBeenCalled();

    // L'adjunt surt a l'avís i editar-lo o canviar el text torna a avisar.
    notifyAdf.mockClear();
    const withAttachment = await app.inject({
      method: "POST",
      url: `/api/federations/${federation.id}/announcements`,
      headers: { cookie: coord278Cookie },
      payload: {
        titol: "Amb cartell",
        cos: "Text",
        adf_ids: [ADF_278, ADF_279],
        attachment: {
          filename: "cartell.pdf",
          mime_type: "application/pdf",
          data_base64: Buffer.from("%PDF-1.4\ntext").toString("base64"),
        },
      },
    });
    expect(withAttachment.statusCode).toBe(201);
    const attached = withAttachment.json<FederationAnnouncement>();
    expect(notifyAdf.mock.calls[0]?.[1]).toContain("Adjunt: cartell.pdf");

    notifyAdf.mockClear();
    await app.inject({
      method: "PATCH",
      url: `/api/federations/${federation.id}/announcements/${attached.id}`,
      headers: { cookie: coord278Cookie },
      payload: { titol: "Amb cartell", cos: "Text", adf_ids: [ADF_278, ADF_279] },
    });
    expect(notifyAdf).not.toHaveBeenCalled();

    const edited = await app.inject({
      method: "PATCH",
      url: `/api/federations/${federation.id}/announcements/${attached.id}`,
      headers: { cookie: coord278Cookie },
      payload: { titol: "Cartell corregit" },
    });
    expect(edited.statusCode).toBe(200);
    expect(notifyAdf.mock.calls.length).toBeGreaterThan(0);
    expect(notifyAdf.mock.calls[0]?.[1]).toContain("Comunicat de federació actualitzat");
    expect(notifyAdf.mock.calls[0]?.[1]).toContain("Cartell corregit");

    notifyAdf.mockClear();
    await app.inject({
      method: "DELETE",
      url: `/api/federations/${federation.id}/announcements/${targeted.id}/attachment`,
      headers: { cookie: coord278Cookie },
    });
    expect(notifyAdf).not.toHaveBeenCalled();
    await app.inject({
      method: "DELETE",
      url: `/api/federations/${federation.id}/announcements/${attached.id}/attachment`,
      headers: { cookie: coord278Cookie },
    });
    expect(notifyAdf.mock.calls[0]?.[1]).toContain("Comunicat de federació actualitzat");
  });

  it("audita les mutacions de federació i comunicats", async () => {
    const federation = await createFederation("Comarcal", [ADF_278]);
    await addMember(federation.id, COORD_278_ID);
    const cookie = await loginCookie(app, "278/001");
    const announcement = await createAnnouncement(federation.id, cookie);
    await app.inject({
      method: "PUT",
      url: `/api/federations/${federation.id}/announcements/${announcement.id}/attachment`,
      headers: { cookie },
      payload: {
        filename: "cartell.pdf",
        mime_type: "application/pdf",
        data_base64: Buffer.from("%PDF-1.4\ntext").toString("base64"),
      },
    });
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
      { entity: "comunicat", action: "comunicat.attachment" },
    ]) {
      expect(rows).toContainEqual(expected);
    }
    const deletedAnnouncement = db
      .select({ adf_id: auditLog.adf_id })
      .from(auditLog)
      .where(and(eq(auditLog.entity, "comunicat"), eq(auditLog.action, "comunicat.delete")))
      .get();
    expect(deletedAnnouncement?.adf_id).toBe(ADF_278);
  });
});

describe("fitxers dels adjunts en esborrar", () => {
  it("esborrar el comunicat, treure l'ADF o esborrar la federació esborra el fitxer", async () => {
    const federation = await createFederation("Comarcal", [ADF_278, ADF_279]);
    await addMember(federation.id, COORD_278_ID);
    const upload = async (id: string): Promise<void> => {
      const response = await app.inject({
        method: "PUT",
        url: `/api/federations/${federation.id}/announcements/${id}/attachment`,
        headers: { cookie: coord278Cookie },
        payload: {
          filename: "cartell.pdf",
          mime_type: "application/pdf",
          data_base64: Buffer.from("%PDF-1.4\ntext").toString("base64"),
        },
      });
      expect(response.statusCode).toBe(200);
    };

    const deleted = await createAnnouncement(federation.id, coord278Cookie);
    await upload(deleted.id);
    expect(fs.existsSync(attachmentFilePath(deleted.id))).toBe(true);
    const remove = await app.inject({
      method: "DELETE",
      url: `/api/federations/${federation.id}/announcements/${deleted.id}`,
      headers: { cookie: coord278Cookie },
    });
    expect(remove.statusCode).toBe(204);
    expect(fs.existsSync(attachmentFilePath(deleted.id))).toBe(false);

    // Un comunicat només per a 279 cau quan 279 surt de la federació.
    const orphan = await createAnnouncement(federation.id, coord278Cookie, "Només 279", [ADF_279]);
    await upload(orphan.id);
    const narrowed = await updateFederation(federation.id, { adf_ids: [ADF_278] });
    expect(narrowed.adfs.map((adf) => adf.id)).toEqual([ADF_278]);
    expect(fs.existsSync(attachmentFilePath(orphan.id))).toBe(false);

    // Esborrar una ADF fa caure els comunicats que es queden sense destinatàries.
    createAdf(280);
    await updateFederation(federation.id, { adf_ids: [ADF_278, 280] });
    const adfOnly = await createAnnouncement(federation.id, coord278Cookie, "Només 280", [280]);
    await upload(adfOnly.id);
    const adfDeleted = await app.inject({
      method: "DELETE",
      url: "/api/adfs/280",
      headers: { cookie: adminCookie },
    });
    expect(adfDeleted.statusCode).toBe(200);
    expect(fs.existsSync(attachmentFilePath(adfOnly.id))).toBe(false);

    const cascaded = await createAnnouncement(federation.id, coord278Cookie);
    await upload(cascaded.id);
    const federationDeleted = await app.inject({
      method: "DELETE",
      url: `/api/federations/${federation.id}`,
      headers: { cookie: adminCookie },
    });
    expect(federationDeleted.statusCode).toBe(204);
    expect(fs.existsSync(attachmentFilePath(cascaded.id))).toBe(false);
  });
});

describe("«veure com» i federacions", () => {
  it("un admin amb rol de federació el conserva i pot crear comunicats com a coordinador o voluntari", async () => {
    const federation = await createFederation("Comarcal", [ADF_278, ADF_279]);
    await addMember(federation.id, COORD_278_ID);
    const general = await createAnnouncement(federation.id, coord278Cookie, "General");
    const for278 = await createAnnouncement(federation.id, coord278Cookie, "Per a 278", [ADF_278]);
    const for279 = await createAnnouncement(federation.id, coord278Cookie, "Per a 279", [ADF_279]);

    // Un admin que és d'una ADF de la federació i hi té el rol de federació.
    createUser({ id: "user-admin-278", username: "278/admin", role: "admin", adfId: ADF_278 });
    await addMember(federation.id, "user-admin-278");
    const admin278Cookie = await loginCookie(app, "278/admin");

    const mine = await app.inject({
      method: "GET",
      url: "/api/federation",
      headers: { cookie: admin278Cookie, "x-view-role": "coordinador" },
    });
    expect(mine.statusCode).toBe(200);
    expect(mine.json<{ federation: { id: number } | null }>().federation?.id).toBe(federation.id);

    const list = await app.inject({
      method: "GET",
      url: `/api/federations/${federation.id}/announcements`,
      headers: { cookie: admin278Cookie, "x-view-role": "coordinador" },
    });
    expect(list.statusCode).toBe(200);
    expect(
      list
        .json<FederationAnnouncement[]>()
        .map((item) => item.id)
        .sort(),
    ).toEqual([general.id, for278.id, for279.id].sort());

    // Si l'ADF efectiva és de la mateixa federació, conserva el rol i ho veu tot.
    const as279 = await app.inject({
      method: "GET",
      url: `/api/federations/${federation.id}/announcements`,
      headers: {
        cookie: admin278Cookie,
        "x-view-role": "voluntari",
        "x-view-adf-id": String(ADF_279),
      },
    });
    expect(as279.statusCode).toBe(200);
    expect(
      as279
        .json<FederationAnnouncement[]>()
        .map((item) => item.id)
        .sort(),
    ).toEqual([general.id, for278.id, for279.id].sort());

    // La vista conserva el rol de federació: pot crear comunicats.
    for (const viewRole of ["coordinador", "voluntari"] as const) {
      const create = await app.inject({
        method: "POST",
        url: `/api/federations/${federation.id}/announcements`,
        headers: { cookie: admin278Cookie, "x-view-role": viewRole },
        payload: { titol: `Nou com a ${viewRole}`, cos: "Text", adf_ids: [ADF_278] },
      });
      expect(create.statusCode).toBe(201);
    }

    // Una ADF fora de la federació no veu els comunicats ni la federació.
    addUser280();
    const outside = await app.inject({
      method: "GET",
      url: `/api/federations/${federation.id}/announcements`,
      headers: {
        cookie: admin278Cookie,
        "x-view-role": "coordinador",
        "x-view-adf-id": "280",
      },
    });
    expect(outside.statusCode).toBe(403);
    const noFederation = await app.inject({
      method: "GET",
      url: "/api/federation",
      headers: {
        cookie: admin278Cookie,
        "x-view-role": "coordinador",
        "x-view-adf-id": "280",
      },
    });
    expect(noFederation.statusCode).toBe(200);
    expect(noFederation.json<{ federation: null; unread_announcements: number }>()).toEqual({
      federation: null,
      unread_announcements: 0,
    });
  });

  it("sense rol de federació la vista de coordinador només veu la seva ADF i no pot crear comunicats", async () => {
    const federation = await createFederation("Comarcal", [ADF_278, ADF_279]);
    await addMember(federation.id, COORD_278_ID);
    const general = await createAnnouncement(federation.id, coord278Cookie, "General");
    const for278 = await createAnnouncement(federation.id, coord278Cookie, "Per a 278", [ADF_278]);
    await createAnnouncement(federation.id, coord278Cookie, "Per a 279", [ADF_279]);

    createUser({ id: "user-admin-278", username: "278/admin", role: "admin", adfId: ADF_278 });
    const admin278Cookie = await loginCookie(app, "278/admin");

    const list = await app.inject({
      method: "GET",
      url: `/api/federations/${federation.id}/announcements`,
      headers: { cookie: admin278Cookie, "x-view-role": "coordinador" },
    });
    expect(list.statusCode).toBe(200);
    expect(
      list
        .json<FederationAnnouncement[]>()
        .map((item) => item.id)
        .sort(),
    ).toEqual([general.id, for278.id].sort());

    const create = await app.inject({
      method: "POST",
      url: `/api/federations/${federation.id}/announcements`,
      headers: { cookie: admin278Cookie, "x-view-role": "coordinador" },
      payload: { titol: "No permès", cos: "Text", adf_ids: [ADF_278] },
    });
    expect(create.statusCode).toBe(403);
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
    seedEvent("fed-278", ADF_278, "FEDERACIO", federation.id);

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
    ).toEqual(["fed-278", "shared-278", "shared-279"]);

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
    ).toEqual(["fed-278", "priv-278", "shared-278", "shared-279"]);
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
