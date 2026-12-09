import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";

import { HidrantsRepository } from "../../db/repositories/hidrantsRepository.js";
import { BadRequestError } from "../../errors.js";
import { isConfigured } from "../../services/osmApi.js";
import type { OsmPendingResponse } from "@territoriadf/contracts/osm";
import { pendingQuerySchema, VIEW_SYNC } from "./shared.js";

/** Lectura de l'estat: token, comptadors, pendents per ADF i revisions. */
export function registerOsmStatusRoutes(app: FastifyInstance): void {
  const typed = app.withTypeProvider<ZodTypeProvider>();

  /**
   * GET /api/osm/status → estat del token i comptador de conflictes.
   * Sense `?adf=` les estadístiques són globals; amb `?adf=ID`, només d'aquella ADF.
   */
  typed.get(
    "/api/osm/status",
    {
      preHandler: VIEW_SYNC,
      schema: {
        tags: ["osm"],
        summary: "Estat de la sincronització amb OSM",
        querystring: pendingQuerySchema,
      },
    },
    async (request, reply) => {
      const configured = isConfigured();
      const adfId = request.query.adf;
      const conflicts = HidrantsRepository.findConflicts(adfId);
      const stats = HidrantsRepository.getSyncStats(adfId);
      return reply.send({ configured, conflictCount: conflicts.length, stats });
    },
  );

  /** GET /api/osm/pending?adf=ID → canvis pendents per ADF. */
  typed.get(
    "/api/osm/pending",
    {
      preHandler: VIEW_SYNC,
      schema: {
        tags: ["osm"],
        summary: "Canvis pendents per ADF",
        querystring: pendingQuerySchema,
      },
    },
    async (request, reply) => {
      const adfId = request.query.adf;
      if (!adfId) {
        throw new BadRequestError("Cal especificar l'ADF amb ?adf=ID");
      }
      const pending = HidrantsRepository.findByAdfWithDetails(adfId);
      const stats = HidrantsRepository.getSyncStats(adfId);
      const body: OsmPendingResponse = { pending, stats };
      return reply.send(body);
    },
  );

  /** GET /api/osm/reviews → hidrants amb dades per revisar abans de pujar. */
  typed.get(
    "/api/osm/reviews",
    {
      preHandler: VIEW_SYNC,
      schema: { tags: ["osm"], summary: "Hidrants pendents de revisió" },
    },
    async (_request, reply) => {
      const reviews = HidrantsRepository.findByReview();
      const formatted = reviews.map((h) => ({
        id: h.id,
        osm_id: h.osm_id,
        lat: h.lat,
        lon: h.lon,
        sync_error: h.sync_error?.kind === "review" ? h.sync_error.issues : [],
      }));
      return reply.send({ reviews: formatted, count: formatted.length });
    },
  );
}
