import type { FastifyInstance, RouteOptions } from "fastify";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { requireAuth } from "../src/plugins/authorize.js";
import { openApiDocsEnabled } from "../src/utils/config.js";
import { createTestApp } from "./helpers/app.js";
import { registeredRoutes } from "./helpers/routes.js";

/** Operació d'OpenAPI; `security: []` vol dir «no demana sessió». */
type Operation = { security?: unknown[] };

/** El document que serveix `GET /api/openapi.json`. */
type OpenApiDoc = {
  components: { securitySchemes: Record<string, unknown> };
  security?: unknown[];
  paths: Record<string, Record<string, Operation>>;
};

let app: FastifyInstance;
let doc: OpenApiDoc;

beforeAll(async () => {
  app = await createTestApp();
  const response = await app.inject({ method: "GET", url: "/api/openapi.json" });
  expect(response.statusCode).toBe(200);
  doc = response.json<OpenApiDoc>();
});

afterAll(async () => {
  await app.close();
});

/** `preHandler` pot ser una funció o un array. */
function guards(route: RouteOptions): readonly unknown[] {
  const preHandler = route.preHandler;
  if (!preHandler) {
    return [];
  }
  return Array.isArray(preHandler) ? preHandler : [preHandler];
}

/** Fastify escriu `/api/adfs/:id`; OpenAPI, `/api/adfs/{id}`. */
function docPath(url: string): string {
  return url.replace(/:([A-Za-z0-9_]+)/g, "{$1}");
}

describe("OpenAPI i guards de sessió", () => {
  it("inclou les rutes principals", () => {
    expect(doc.paths["/api/hidrants"]).toBeDefined();
    expect(doc.paths["/api/users"]).toBeDefined();
  });

  it("declara cookieAuth i marca les rutes públiques", () => {
    expect(doc.components.securitySchemes.cookieAuth).toMatchObject({
      type: "apiKey",
      in: "cookie",
      name: "auth_token",
    });
    // Requisit global: una ruta privada no ha de declarar res.
    expect(doc.security).toEqual([{ cookieAuth: [] }]);
    expect(doc.paths["/api/users"]?.get?.security).toBeUndefined();

    // Les públiques el desactiven explícitament.
    expect(doc.paths["/api/hidrants"]?.get?.security).toEqual([]);
    expect(doc.paths["/api/config"]?.get?.security).toEqual([]);
    expect(doc.paths["/api/incidencies"]?.get?.security).toEqual([]);
    expect(doc.paths["/api/adfs"]?.get?.security).toEqual([]);
    expect(doc.paths["/api/auth/login"]?.post?.security).toEqual([]);
    expect(doc.paths["/healthz"]?.get?.security).toEqual([]);
  });

  it("cada ruta sense guard de sessió declara `security: []`", () => {
    const mismatches: string[] = [];

    for (const route of registeredRoutes()) {
      const methods = (Array.isArray(route.method) ? route.method : [route.method]).filter(
        (method) => method !== "HEAD",
      );
      const needsSession = guards(route).includes(requireAuth);

      for (const method of methods) {
        const operation = doc.paths[docPath(route.url)]?.[method.toLowerCase()];
        const label = `${method} ${route.url}`;

        if (!operation) {
          mismatches.push(`${label}: no surt al document OpenAPI`);
          continue;
        }

        const declaredPublic = Array.isArray(operation.security) && operation.security.length === 0;
        if (needsSession === declaredPublic) {
          mismatches.push(
            needsSession
              ? `${label}: té guard de sessió i declara security: []`
              : `${label}: no té guard de sessió i no declara security: []`,
          );
        }
      }
    }

    expect(mismatches).toEqual([]);
  });

  it("la documentació s'exposa fora de producció i no a producció", () => {
    // Sense variable explícita mana NODE_ENV: dev i tests sí, servidor no.
    expect(openApiDocsEnabled(undefined, "development")).toBe(true);
    expect(openApiDocsEnabled(undefined, "test")).toBe(true);
    expect(openApiDocsEnabled(undefined, undefined)).toBe(true);
    expect(openApiDocsEnabled(undefined, "production")).toBe(false);
    // La variable explícita mana sobre l'entorn, en les dues direccions.
    expect(openApiDocsEnabled("false", "development")).toBe(false);
    expect(openApiDocsEnabled("true", "production")).toBe(true);
    expect(openApiDocsEnabled("1", "production")).toBe(true);
  });
});
