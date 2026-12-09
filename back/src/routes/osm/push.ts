import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";

import { HidrantsRepository } from "../../db/repositories/hidrantsRepository.js";
import { BadRequestError } from "../../errors.js";
import { pushSyncToOSM } from "../../services/osmPushSync.js";
import type { OsmDiscardResult, OsmPurgeResult } from "@territoriadf/contracts/osm";
import { MANAGE_SYNC, MANAGE_SYNC_OWN_ADF } from "./shared.js";

/**
 * `adf_id` opcional. `z.coerce` accepta el número o el text que envia un client
 * antic, però rebutja el que no és un enter positiu (`"abc"` → 400) en lloc de
 * deixar arribar un `NaN` als serveis.
 */
const adfIdValue = z.coerce.number().int().positive().optional();
const adfBodySchema = z.object({ adf_id: adfIdValue }).optional();
const idsBodySchema = z.object({ ids: z.array(z.string()).optional() }).optional();
const purgeBodySchema = z
  .object({ adf_id: adfIdValue, ids: z.array(z.string()).optional() })
  .optional();

/** El que escriu a OSM: pujar, descartar canvis locals i purgar els que ja no hi són. */
export function registerOsmPushRoutes(app: FastifyInstance): void {
  const typed = app.withTypeProvider<ZodTypeProvider>();

  typed.post(
    "/api/osm/push-sync",
    {
      preHandler: MANAGE_SYNC_OWN_ADF,
      schema: {
        tags: ["osm"],
        summary: "Puja tots els canvis pendents a OSM",
        body: adfBodySchema,
      },
    },
    async (request, reply) => {
      const adfId = request.body?.adf_id;
      const log = request.log.child({ module: "osm", operation: "pushSync" });
      log.info({ adfId }, "Iniciant push sync global");
      const result = await pushSyncToOSM(adfId ? { adfId } : undefined);
      log.info({ result }, "Push sync completat");
      return reply.send(result);
    },
  );

  typed.post(
    "/api/osm/push-selected",
    {
      preHandler: MANAGE_SYNC,
      schema: {
        tags: ["osm"],
        summary: "Puja els hidrants seleccionats a OSM",
        body: idsBodySchema,
      },
    },
    async (request, reply) => {
      const ids = request.body?.ids;
      if (!ids || ids.length === 0) {
        throw new BadRequestError("Cal especificar els IDs a pujar");
      }
      const log = request.log.child({ module: "osm", operation: "pushSelected" });
      log.info({ count: ids.length, firstIds: ids.slice(0, 3) }, "Iniciant push sync seleccionat");
      const result = await pushSyncToOSM({ ids });
      log.info({ result }, "Push sync seleccionat completat");
      return reply.send(result);
    },
  );

  typed.post(
    "/api/osm/discard-selected",
    {
      preHandler: MANAGE_SYNC,
      schema: {
        tags: ["osm"],
        summary: "Descarta els canvis locals seleccionats",
        body: idsBodySchema,
      },
    },
    async (request, reply) => {
      const ids = request.body?.ids;
      if (!ids || ids.length === 0) {
        throw new BadRequestError("Cal especificar els IDs a descartar");
      }
      const log = request.log.child({ module: "osm", operation: "discardSelected" });
      log.info({ count: ids.length, firstIds: ids.slice(0, 3) }, "Descartant canvis seleccionats");

      // Els PENDING_CREATE mai han existit a OSM → esborrar-los de la BD
      // La resta → marcar SYNCED (els canvis locals es descarten, OSM és la referència)
      const hydrantsToDiscard = HidrantsRepository.findByIds(ids);
      const toDelete = hydrantsToDiscard
        .filter((h) => h.sync_status === "PENDING_CREATE")
        .map((h) => h.id);
      const toSync = hydrantsToDiscard
        .filter((h) => h.sync_status !== "PENDING_CREATE")
        .map((h) => h.id);

      log.info({ toDelete: toDelete.length, toSync: toSync.length }, "Estadístiques descartament");

      if (toDelete.length > 0) {
        HidrantsRepository.deleteMany(toDelete);
        log.info({ count: toDelete.length }, "Hidrants esborrats de BD (mai publicats)");
      }
      if (toSync.length > 0) {
        // Restaurar les etiquetes d'OSM des de remote_osm_tags abans de marcar com a sincronitzat
        const now = new Date().toISOString();
        let restoredCount = 0;
        for (const hydrantId of toSync) {
          const hydrant = hydrantsToDiscard.find((h) => h.id === hydrantId);
          if (hydrant && hydrant.remote_osm_tags && hydrant.adf_id !== null) {
            HidrantsRepository.restoreRemoteTags(hydrantId, hydrant.remote_osm_tags, now);
            restoredCount++;
          }
        }
        log.info(
          { restored: restoredCount, reverted: toSync.length - restoredCount },
          "Canvis locals descartats",
        );
      }

      const body: OsmDiscardResult = { discarded: toSync.length, deleted: toDelete.length };
      return reply.send(body);
    },
  );

  typed.post(
    "/api/osm/missing/purge",
    {
      preHandler: MANAGE_SYNC_OWN_ADF,
      schema: {
        tags: ["osm"],
        summary: "Purga els hidrants que ja no són a OSM",
        body: purgeBodySchema,
      },
    },
    async (request, reply) => {
      const adfId = request.body?.adf_id;
      const ids = request.body?.ids && request.body.ids.length > 0 ? request.body.ids : undefined;
      if (!adfId && !ids) {
        throw new BadRequestError("Cal especificar adf_id o els ids a esborrar");
      }
      const deleted = HidrantsRepository.purgeMissingInOsm({ adfId, ids });
      request.log
        .child({ module: "osm", operation: "purgeMissing" })
        .info({ adfId, ids: ids?.length, deleted }, "Hidrants que ja no són a OSM esborrats");
      const body: OsmPurgeResult = { deleted };
      return reply.send(body);
    },
  );
}
