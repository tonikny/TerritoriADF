import { MAP_ENGINE_REASONS, MAP_ENGINES } from "@territoriadf/contracts/monitoring";
import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";

import { defaultDeps, type ServiceDeps } from "../services/deps.js";
import { recordEngineUsage } from "../services/engineUsage.js";
import { dayOf } from "../services/monitoring/dates.js";

/**
 * `POST /api/map-engine` — quin motor de mapa ha resolt el navegador.
 *
 * És la dada que V4-20 demanava per decidir el futur de Leaflet: quants
 * navegadors acaben a cada motor i per quin motiu. Compta resolucions, no
 * persones: el cos només porta el motor i el motiu, i no es desa ni la IP ni cap
 * identificador de sessió. Per això la ruta és oberta i respon sempre `204`; el
 * client no n'espera res.
 *
 * **No hi ha fre per IP, a propòsit.** Darrere del Nginx del host, i sense
 * `TRUST_PROXY`, `request.ip` és la IP del proxy: tots els navegadors
 * compartirien una sola clau i un fre baix descartaria gairebé totes les
 * mostres. L'operació és un increment en memòria amb un espai de claus tancat
 * (dos motors × sis motius × els dies del buffer), així que no cal limitar-la
 * per protegir el disc; l'abocament a la BD va a `services/engineUsage.ts`.
 * El motiu complet és al capçal d'aquell mòdul.
 */

/** Cos màxim: dos enums curts i claus JSON. */
const BODY_LIMIT_BYTES = 512;

const engineBody = z.object({
  engine: z.enum(MAP_ENGINES).describe("Motor que s'ha resolt"),
  reason: z.enum(MAP_ENGINE_REASONS).describe("Per què s'ha triat aquest motor"),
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
        summary: "Motor de mapa resolt pel navegador (comptador anònim)",
        security: [],
        body: engineBody,
      },
    },
    async (request, reply) => {
      // Només memòria: no pot fallar i no obre cap escriptura.
      recordEngineUsage({
        day: dayOf(deps.clock.nowIso()),
        engine: request.body.engine,
        reason: request.body.reason,
      });

      return reply.code(204).send("");
    },
  );
}
