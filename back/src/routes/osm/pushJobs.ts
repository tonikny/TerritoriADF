import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";

import type { ActiveSyncJobResponse, SyncJobResponse } from "@territoriadf/contracts/sync";
import { JobsRepository } from "../../db/repositories/jobsRepository.js";
import { NotFoundError } from "../../errors.js";
import { MANAGE_SYNC } from "./shared.js";

/**
 * Consulta dels jobs del push d'OSM (V4-03).
 *
 * El `POST` de push retorna un `202` amb el job; el client en segueix el
 * progrés aquí. `active` serveix per retrobar un push en curs després de
 * recarregar la pàgina o reconnectar-se.
 */
export function registerOsmJobRoutes(app: FastifyInstance): void {
  const typed = app.withTypeProvider<ZodTypeProvider>();

  typed.get(
    "/api/osm/push-jobs/active",
    {
      preHandler: MANAGE_SYNC,
      schema: { tags: ["osm"], summary: "Push d'OSM en curs, si n'hi ha" },
    },
    async (_request, reply) => {
      const body: ActiveSyncJobResponse = { job: JobsRepository.findActive("osm_push") };
      return reply.send(body);
    },
  );

  typed.get(
    "/api/osm/push-jobs/:id",
    {
      preHandler: MANAGE_SYNC,
      schema: {
        tags: ["osm"],
        summary: "Estat i progrés d'un push d'OSM",
        params: z.object({ id: z.string().uuid() }),
      },
    },
    async (request, reply) => {
      const job = JobsRepository.findById(request.params.id);
      if (!job) {
        throw new NotFoundError("Job no trobat");
      }
      const body: SyncJobResponse = { job };
      return reply.send(body);
    },
  );
}
