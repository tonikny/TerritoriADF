import type { FastifyInstance, RouteOptions } from "fastify";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { requireAuth } from "../src/plugins/authorize.js";
import { createTestApp } from "./helpers/app.js";
import { registeredRoutes } from "./helpers/routes.js";

/** Operació d'OpenAPI; `security: []` vol dir «no demana sessió». */
type Operation = { security?: unknown[] };

let app: FastifyInstance;

beforeAll(async () => {
  app = await createTestApp();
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
  it("cada ruta sense guard de sessió declara `security: []`", async () => {
    const response = await app.inject({ method: "GET", url: "/api/openapi.json" });
    expect(response.statusCode).toBe(200);
    const doc = response.json<{ paths: Record<string, Record<string, Operation>> }>();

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
});
