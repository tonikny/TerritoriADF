import type { FastifyRequest } from "fastify";
import { describe, expect, it } from "vitest";

import { AppError } from "../src/errors.js";
import {
  ADF_FROM_BODY,
  ADF_FROM_QUERY,
  ADF_FROM_QUERY_OR_BODY,
  requireAdfScope,
} from "../src/plugins/authorize.js";

type TestUser = { id: string; role: "admin" | "coordinador" | "voluntari"; adf_id: number | null };

const ADMIN: TestUser = { id: "user-admin", role: "admin", adf_id: null };
const COORD_278: TestUser = { id: "user-coord-278", role: "coordinador", adf_id: 278 };

/** El guard només llegeix `authUser`, `query` i `body`: prou per provar-lo sol. */
function request(
  options: {
    user?: TestUser;
    query?: Record<string, unknown>;
    body?: Record<string, unknown>;
  } = {},
): FastifyRequest {
  return {
    authUser: options.user,
    query: options.query ?? {},
    body: options.body ?? {},
  } as unknown as FastifyRequest;
}

/** Codi de l'error que llança el guard, o `null` si deixa passar. */
async function codeOf(
  guard: (request: FastifyRequest) => Promise<void>,
  req: FastifyRequest,
): Promise<string | null> {
  try {
    await guard(req);
    return null;
  } catch (error) {
    if (error instanceof AppError) {
      return error.code;
    }
    throw error;
  }
}

describe("requireAdfScope", () => {
  it("deixa passar l'ADF pròpia", async () => {
    const guard = requireAdfScope(ADF_FROM_QUERY);
    expect(await codeOf(guard, request({ user: COORD_278, query: { adf: "278" } }))).toBeNull();
  });

  it("rebutja amb 403 l'ADF d'una altra", async () => {
    const guard = requireAdfScope(ADF_FROM_QUERY);
    expect(await codeOf(guard, request({ user: COORD_278, query: { adf: 279 } }))).toBe(
      "ADF_FORBIDDEN",
    );
  });

  it("l'admin passa amb qualsevol ADF", async () => {
    const guard = requireAdfScope(ADF_FROM_QUERY);
    expect(await codeOf(guard, request({ user: ADMIN, query: { adf: 279 } }))).toBeNull();
  });

  it("un valor no numèric és 400 i no passa en silenci", async () => {
    const guard = requireAdfScope(ADF_FROM_QUERY);
    expect(await codeOf(guard, request({ user: COORD_278, query: { adf: "abc" } }))).toBe(
      "ADF_NOT_IDENTIFIED",
    );
    expect(await codeOf(guard, request({ user: ADMIN, query: { adf: "abc" } }))).toBe(
      "ADF_NOT_IDENTIFIED",
    );
  });

  it("sense ADF és opcional si la ruta no ho declara", async () => {
    const guard = requireAdfScope(ADF_FROM_QUERY);
    expect(await codeOf(guard, request({ user: COORD_278 }))).toBeNull();
    expect(await codeOf(guard, request({ user: ADMIN }))).toBeNull();
  });

  it("amb `required: true` l'ADF absent és 400", async () => {
    const guard = requireAdfScope(ADF_FROM_QUERY_OR_BODY, { required: true });
    expect(await codeOf(guard, request({ user: COORD_278 }))).toBe("ADF_NOT_IDENTIFIED");
    expect(await codeOf(guard, request({ user: ADMIN }))).toBe("ADF_NOT_IDENTIFIED");
  });

  it("llegeix el cos quan la ruta ho declara", async () => {
    const guard = requireAdfScope(ADF_FROM_BODY, { required: true });
    expect(await codeOf(guard, request({ user: COORD_278, body: { adf_id: 278 } }))).toBeNull();
    expect(await codeOf(guard, request({ user: COORD_278, body: { adf_id: "279" } }))).toBe(
      "ADF_FORBIDDEN",
    );
  });

  it("sense sessió no s'hi oposa: `requireAuth` va primer", async () => {
    const guard = requireAdfScope(ADF_FROM_QUERY, { required: true });
    expect(await codeOf(guard, request())).toBeNull();
  });
});
