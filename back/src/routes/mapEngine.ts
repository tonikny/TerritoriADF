import { LEAFLET_CASE_REASONS } from "@territoriadf/contracts/monitoring";
import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";

import { defaultDeps, type ServiceDeps } from "../services/deps.js";
import { recordLeafletCase } from "../services/engineUsage.js";
import { dayOf } from "../services/monitoring/dates.js";

/**
 * `POST /api/map-engine` — el navegador ha acabat a Leaflet i per què.
 *
 * És la dada que V4-20 demanava per decidir el futur de Leaflet: quants
 * navegadors hi cauen i per quin motiu. Els èxits de MapLibre no s'envien mai;
 * el client filtra (`front/src/map/core/engineUsage.ts`) i aquí només hi cap un
 * motiu. Compta resolucions, no persones: no es desa ni la IP ni cap
 * identificador de sessió, i la ruta és oberta i respon sempre `204`.
 *
 * **No hi ha fre per IP, a propòsit.** Darrere del Nginx del host, i sense
 * `TRUST_PROXY`, `request.ip` és la IP del proxy: tots els navegadors
 * compartirien una sola clau i un fre baix descartaria mostres en bloc.
 * L'operació és un increment en memòria amb un espai de claus tancat (quatre
 * motius × els dies del buffer), així que no cal limitar-la per protegir el
 * disc; l'abocament a la BD va a `services/engineUsage.ts`.
 */

/** Cos màxim: un enum curt i claus JSON. */
const BODY_LIMIT_BYTES = 256;

const leafletCaseBody = z.object({
  reason: z.enum(LEAFLET_CASE_REASONS).describe("Per què el navegador ha acabat a Leaflet"),
});

export function registerMapEngineRoutes(
  app: FastifyInstance,
  deps: ServiceDeps = defaultDeps,
): void {
  const typed = app.withTypeProvider<ZodTypeProvider>();

  typed.post(
    "/api/map-engine",
    {
      bodyLimit: BODY_LIMIT_BYTES,
      schema: {
        tags: ["monitoring"],
        summary: "Cas de Leaflet al navegador (comptador anònim)",
        security: [],
        body: leafletCaseBody,
      },
    },
    async (request, reply) => {
      // Només memòria: no pot fallar i no obre cap escriptura.
      recordLeafletCase({
        day: dayOf(deps.clock.nowIso()),
        reason: request.body.reason,
      });

      return reply.code(204).send("");
    },
  );
}
