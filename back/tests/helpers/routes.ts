// Rutes tal com les registra Fastify, sense muntar l'aplicació. `/api/docs` i
// `/api/openapi.json` no hi surten: no passen per `registerRoutes()`.
import Fastify, { type RouteOptions } from "fastify";

import { registerRoutes } from "../../src/routes/index.js";

export function registeredRoutes(): RouteOptions[] {
  const probe = Fastify({ logger: false });
  const routes: RouteOptions[] = [];
  probe.addHook("onRoute", (route) => {
    routes.push(route);
  });
  registerRoutes(probe);
  return routes;
}

/** Camins únics, sense les rutes només `HEAD`. */
export function registeredUrls(): string[] {
  const urls = new Set<string>();
  for (const route of registeredRoutes()) {
    const methods = Array.isArray(route.method) ? route.method : [route.method];
    if (methods.every((method) => method === "HEAD")) {
      continue;
    }
    urls.add(route.url);
  }
  return [...urls];
}
