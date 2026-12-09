import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";

import { HidrantsRepository } from "../../db/repositories/hidrantsRepository.js";
import { BadRequestError } from "../../errors.js";
import {
  generateOscFile,
  getConflicts,
  resolveAfterJOSM,
} from "../../services/osmConflictResolver.js";
import type { OsmDiff } from "@territoriadf/contracts/osm";
import { idBodySchema, idParamsSchema, MANAGE_SYNC, VIEW_SYNC } from "./shared.js";

/** Conflictes amb OSM: llistar-los, exportar-los, resoldre'ls i veure'n el diff. */
export function registerOsmConflictRoutes(app: FastifyInstance): void {
  const typed = app.withTypeProvider<ZodTypeProvider>();

  /** GET /api/osm/conflicts → llistat de conflictes amb detalls. */
  typed.get(
    "/api/osm/conflicts",
    {
      preHandler: VIEW_SYNC,
      schema: { tags: ["osm"], summary: "Llista de conflictes amb OSM" },
    },
    async (request, reply) => {
      const conflicts = getConflicts();
      request.log
        .child({ module: "osm", operation: "listConflicts" })
        .info({ count: conflicts.length }, "Llistant conflictes");
      return reply.send(conflicts);
    },
  );

  /** GET /api/osm/conflicts/osc → descarregar .osc únic amb tots els conflictes. */
  typed.get(
    "/api/osm/conflicts/osc",
    {
      preHandler: VIEW_SYNC,
      schema: { tags: ["osm"], summary: "Descarrega els conflictes en .osc" },
    },
    async (_request, reply) => {
      const osc = generateOscFile();
      if (!osc) {
        return reply.send({ message: "No hi ha conflictes per exportar" });
      }
      return reply
        .header("Content-Type", "application/xml")
        .header("Content-Disposition", 'attachment; filename="conflictes_osc.osc"')
        .send(osc);
    },
  );

  /** POST /api/osm/conflicts/resolve → resoldre un conflicte després de JOSM. */
  typed.post(
    "/api/osm/conflicts/resolve",
    {
      preHandler: MANAGE_SYNC,
      schema: {
        tags: ["osm"],
        summary: "Resol un conflicte després de JOSM",
        body: idBodySchema,
      },
    },
    async (request, reply) => {
      const id = request.body?.id;
      if (!id) {
        throw new BadRequestError("Cal especificar l'id del conflicte");
      }
      const resolved = await resolveAfterJOSM(id);
      return reply.send({ resolved });
    },
  );

  /** POST /api/osm/pull-hydrant → aplicar la versió d'OSM a un hidrant individual. */
  typed.post(
    "/api/osm/pull-hydrant",
    {
      preHandler: MANAGE_SYNC,
      schema: {
        tags: ["osm"],
        summary: "Baixa un hidrant d'OSM i resol el conflicte",
        body: idBodySchema,
      },
    },
    async (request, reply) => {
      const id = request.body?.id;
      if (!id) {
        throw new BadRequestError("Cal especificar l'id del hidrant");
      }
      const log = request.log.child({ module: "osm", operation: "pullHydrant" });
      log.info({ id }, "Baixant hidrant individual d'OSM");

      const hydrant = HidrantsRepository.findByIds([id])[0];
      if (!hydrant) {
        log.error({ id }, "Hidrant no trobat");
        throw new BadRequestError("Hidrant no trobat");
      }
      if (!hydrant.osm_id) {
        log.error({ id }, "Hidrant sense osm_id");
        throw new BadRequestError("L'hidrant no té osm_id associat");
      }

      // Descarregar node des d'OSM
      const { queryOverpass } = await import("../../services/overpass.js");
      const result = await queryOverpass(`[out:json];node(${hydrant.osm_id});out body;`);
      const osmNode = result.ok ? result.data.elements?.[0] : undefined;
      if (!osmNode) {
        log.error({ osm_id: hydrant.osm_id }, "Error baixant node d'OSM");
        throw new BadRequestError(`No s'ha pogut obtenir el node ${hydrant.osm_id} d'OSM`);
      }
      log.info(
        { osmVersion: osmNode.version, localVersion: hydrant.osm_version },
        "Hidrant descarregat d'OSM",
      );

      HidrantsRepository.resolveConflict(hydrant.id, {
        osmVersion: osmNode.version,
        lat: osmNode.lat,
        lon: osmNode.lon,
        osmTags: osmNode.tags ?? {},
      });

      log.info({ id, osmVersion: osmNode.version }, "Conflicte resolt (baixat OSM)");
      return reply.send({ success: true });
    },
  );

  /** GET /api/osm/diff/:id → diff local vs OSM per un hidrant. */
  typed.get(
    "/api/osm/diff/:id",
    {
      preHandler: VIEW_SYNC,
      schema: {
        tags: ["osm"],
        summary: "Diff local vs OSM d'un hidrant",
        params: idParamsSchema,
      },
    },
    async (request, reply) => {
      const hydrant = HidrantsRepository.findByIds([request.params.id])[0];
      if (!hydrant) {
        throw new BadRequestError("Hidrant no trobat");
      }
      if (!hydrant.osm_id) {
        return reply.send({ diff: null });
      }

      // Si CONFLICT amb sync_error pre-computat, reutilitzar
      if (hydrant.sync_status === "CONFLICT" && hydrant.sync_error?.kind === "conflict") {
        const errData = hydrant.sync_error;
        if (errData.osmTags && errData.localTags) {
          const diff: OsmDiff = {
            osmTags: errData.localTags,
            remoteOsmTags: errData.osmTags,
            localLat: errData.localLat ?? hydrant.lat,
            localLon: errData.localLon ?? hydrant.lon,
            remoteLat: errData.osmLat,
            remoteLon: errData.osmLon,
          };
          return reply.send({ diff });
        }
      }

      // Si tenim dades remotes guardades (PENDING_UPDATE, ERROR, REVIEW, etc.)
      if (hydrant.remote_osm_tags) {
        const osmTags = hydrant.osm_tags ?? {};
        const remoteOsmTags = hydrant.remote_osm_tags;
        const diff: OsmDiff = {
          osmTags,
          remoteOsmTags,
          localLat: hydrant.lat,
          localLon: hydrant.lon,
          remoteLat: hydrant.remote_lat ?? hydrant.lat,
          remoteLon: hydrant.remote_lon ?? hydrant.lon,
        };
        return reply.send({ diff });
      }

      return reply.send({ diff: null });
    },
  );
}
