/**
 * Registre d'accessos (pas 3 del monitoratge): cada login, logout, canvi de
 * contrasenya i enllaç d'accés deixa una fila a `access_events` amb qui, quan,
 * des d'on i amb quin resultat — i **mai** amb la contrasenya.
 */
import type { FastifyInstance } from "fastify";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { db } from "../src/db/index.js";
import { MonitoringRepository } from "../src/db/repositories/monitoringRepository.js";
import { accessEvents } from "../src/db/schema.js";
import { createTestApp, login, loginCookie } from "./helpers/app.js";
import { COORD_278_ID, resetWorld, TEST_PASSWORD } from "./helpers/db.js";

let app: FastifyInstance;

/** Accessos desats, del més recent al més antic. */
function events() {
  return MonitoringRepository.listAccess({ limit: 100 });
}

beforeAll(async () => {
  app = await createTestApp();
});

afterAll(async () => {
  await app.close();
});

beforeEach(() => {
  resetWorld();
  db.delete(accessEvents).run();
});

describe("login", () => {
  it("deixa rastre d'un login correcte amb el requestId de la resposta", async () => {
    const response = await login(app, "278/001");

    expect(response.statusCode).toBe(200);
    const [event] = events();
    expect(event).toMatchObject({ kind: "login", result: "ok", username: "278/001" });
    expect(event?.user_id).toBe(COORD_278_ID);
    expect(event?.ip).toBe("127.0.0.1");
    expect(event?.request_id).toBe(response.headers["x-request-id"]);
  });

  it("deixa rastre d'un login fallit, també d'un usuari inexistent", async () => {
    const response = await login(app, "278/998", "IncorrectaSegura123");

    expect(response.statusCode).toBe(401);
    const [event] = events();
    expect(event).toMatchObject({ kind: "login", result: "fail", username: "278/998" });
    // No existeix: no hi ha usuari que apuntar, però sí el nom que s'ha provat.
    expect(event?.user_id).toBeNull();
  });

  it("desa l'usuari quan el login fallit és d'un usuari que existeix", async () => {
    const response = await login(app, "278/001", "IncorrectaSegura123");

    expect(response.statusCode).toBe(401);
    const failed = events().find((event) => event.result === "fail");
    expect(failed).toMatchObject({ username: "278/001", user_id: COORD_278_ID });
  });

  it("deixa rastre del bloqueig del fre de força bruta", async () => {
    // Username propi: els comptadors del fre són estat de mòdul.
    for (let attempt = 0; attempt < 5; attempt++) {
      expect((await login(app, "278/997", "Incorrecta123")).statusCode).toBe(401);
    }

    const blocked = await login(app, "278/997", "Incorrecta123");
    expect(blocked.statusCode).toBe(429);

    expect(events().filter((event) => event.result === "blocked")).toHaveLength(1);
    expect(events().filter((event) => event.result === "fail")).toHaveLength(5);
  });

  it("trunca el user_agent a 200 caràcters", async () => {
    await app.inject({
      method: "POST",
      url: "/api/auth/login",
      headers: { "user-agent": "A".repeat(300) },
      payload: { username: "278/001", password: TEST_PASSWORD },
    });

    expect(events()[0]?.user_agent).toHaveLength(200);
  });

  it("no desa cap contrasenya ni hash", async () => {
    await login(app, "278/001", "IncorrectaSegura123");
    await login(app, "278/001");

    const dump = JSON.stringify(events());
    expect(dump).not.toContain("IncorrectaSegura123");
    expect(dump).not.toContain(TEST_PASSWORD);
    expect(dump).not.toContain("$2");
  });
});

describe("logout i canvi de contrasenya", () => {
  it("deixa rastre del logout", async () => {
    const cookie = await loginCookie(app, "278/001");

    const response = await app.inject({
      method: "POST",
      url: "/api/auth/logout",
      headers: { cookie },
    });

    expect(response.statusCode).toBe(200);
    const logout = events().find((event) => event.kind === "logout");
    expect(logout).toMatchObject({ result: "ok", user_id: COORD_278_ID, username: "278/001" });
  });

  it("no deixa rastre d'un logout sense sessió", async () => {
    const response = await app.inject({ method: "POST", url: "/api/auth/logout" });

    expect(response.statusCode).toBe(200);
    expect(events()).toHaveLength(0);
  });

  it("deixa rastre del canvi de contrasenya sense desar-ne cap", async () => {
    const cookie = await loginCookie(app, "278/001");

    const response = await app.inject({
      method: "PUT",
      url: "/api/auth/password",
      headers: { cookie },
      payload: { currentPassword: TEST_PASSWORD, newPassword: "novaContrasenya9" },
    });

    expect(response.statusCode).toBe(200);
    const change = events().find((event) => event.kind === "password_change");
    expect(change).toMatchObject({ result: "ok", user_id: COORD_278_ID, username: "278/001" });

    const dump = JSON.stringify(events());
    expect(dump).not.toContain("novaContrasenya9");
    expect(dump).not.toContain(TEST_PASSWORD);
  });
});

describe("enllaç d'accés", () => {
  it("deixa rastre quan es tria la contrasenya", async () => {
    const adminCookie = await loginCookie(app, "admin");
    const created = await app.inject({
      method: "POST",
      url: "/api/users",
      headers: { cookie: adminCookie },
      payload: { username: "278/011", role: "voluntari" },
    });
    expect(created.statusCode).toBe(201);
    const token = created.json<{ access_url: string }>().access_url.split("/").pop();

    const redeemed = await app.inject({
      method: "POST",
      url: `/api/auth/access/${token}`,
      payload: { password: "novaContrasenya9" },
    });

    expect(redeemed.statusCode).toBe(200);
    const event = events().find((row) => row.kind === "access_link");
    expect(event).toMatchObject({ result: "ok", username: "278/011" });
    expect(JSON.stringify(events())).not.toContain("novaContrasenya9");
  });
});
