import type { FastifyInstance } from "fastify";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { createTestApp } from "./helpers/app.js";
import { resetWorld, TEST_PASSWORD } from "./helpers/db.js";
import type { ErrorBody } from "./helpers/types.js";

/**
 * Guard d'origen (`back/src/plugins/originGuard.ts`): una mutació amb `Origin`
 * o `Referer` d'un altre host rep 403; una de mateix host o sense cap de les
 * dues capçaleres (webhook de Telegram, `curl`, scripts) passa.
 */

let app: FastifyInstance;

beforeAll(async () => {
  app = await createTestApp();
});

afterAll(async () => {
  await app.close();
});

beforeEach(() => {
  resetWorld();
});

const HOST = "territori.test";

/** `POST /api/auth/login` amb credencials vàlides, per veure si el guard deixa passar. */
function login(headers: Record<string, string>) {
  return app.inject({
    method: "POST",
    url: "/api/auth/login",
    headers: { host: HOST, ...headers },
    payload: { username: "admin", password: TEST_PASSWORD },
  });
}

describe("guard d'origen", () => {
  it("accepta una mutació del mateix host", async () => {
    const response = await login({ origin: `http://${HOST}` });

    expect(response.statusCode).toBe(200);
  });

  it("ignora l'esquema i els ports per defecte del mateix host", async () => {
    const response = await login({ origin: `https://${HOST}:443` });

    expect(response.statusCode).toBe(200);
  });

  it("accepta un port explícit si el Host també el porta", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/api/auth/login",
      headers: { host: `${HOST}:8443`, origin: `https://${HOST}:8443` },
      payload: { username: "admin", password: TEST_PASSWORD },
    });

    expect(response.statusCode).toBe(200);
  });

  it("rebutja amb 403 una mutació d'un altre host", async () => {
    const response = await login({ origin: "https://altre.example" });

    expect(response.statusCode).toBe(403);
    expect(response.json<ErrorBody>()).toMatchObject({
      error: "Origen no permès",
      code: "ORIGIN_NOT_ALLOWED",
    });
    expect(response.json<ErrorBody>().requestId).toEqual(expect.any(String));
    // El handler no s'ha executat: no s'ha creat cap sessió.
    expect(response.cookies.find((c) => c.name === "auth_token")).toBeUndefined();
  });

  it("rebutja un mateix host amb un port diferent", async () => {
    const response = await login({ origin: `http://${HOST}:5173` });

    expect(response.statusCode).toBe(403);
  });

  it("rebutja l'origen «null» (document sandbox o fitxer local)", async () => {
    const response = await login({ origin: "null" });

    expect(response.statusCode).toBe(403);
    expect(response.json<ErrorBody>().code).toBe("ORIGIN_NOT_ALLOWED");
  });

  it("rebutja una mutació sense Origin però amb un Referer aliè", async () => {
    const response = await login({ referer: "https://altre.example/form" });

    expect(response.statusCode).toBe(403);
  });

  it("accepta un Referer del mateix host", async () => {
    const response = await login({ referer: `http://${HOST}/panell` });

    expect(response.statusCode).toBe(200);
  });

  it("accepta els clients que no són navegadors (ni Origin ni Referer)", async () => {
    const response = await login({});

    expect(response.statusCode).toBe(200);
  });

  it("no comprova les lectures", async () => {
    const response = await app.inject({
      method: "GET",
      url: "/healthz",
      headers: { host: HOST, origin: "https://altre.example" },
    });

    expect(response.statusCode).toBe(200);
  });
});
