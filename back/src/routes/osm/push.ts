import type { FastifyInstance, FastifyRequest } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";

import { HidrantsRepository } from "../../db/repositories/hidrantsRepository.js";
import { BadRequestError, UnauthorizedError } from "../../errors.js";
import { enqueueOsmPush } from "../../services/syncJobs.js";
import type { OsmDiscardResult, OsmPurgeResult } from "@territoriadf/contracts/osm";
import { IDEMPOTENCY_HEADER, type SyncJobResponse } from "@territoriadf/contracts/sync";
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

/**
 * Clau d'idempotència del client: prou llarga per no xocar i d'un alfabet
 * innocu, perquè acaba a la consulta i al log. Un valor que no encaixa és un
 * 400; no es descarta en silenci (un reintent sense clau duplicaria el push).
 */
const IDEMPOTENCY_KEY_PATTERN = /^[A-Za-z0-9._:-]{8,128}$/;

function readIdempotencyKey(request: FastifyRequest): string | undefined {
  const raw = request.headers[IDEMPOTENCY_HEADER.toLowerCase()];
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (!value) {
    return undefined;
  }
  if (!IDEMPOTENCY_KEY_PATTERN.test(value)) {
    throw new BadRequestError(
      `La capçalera ${IDEMPOTENCY_HEADER} ha de tenir entre 8 i 128 caràcters [A-Za-z0-9._:-]`,
    );
  }
  return value;
}

/** Qui ha demanat el job. `requireAuth` ja ha passat: aquí no pot ser `null`. */
function actorId(request: FastifyRequest): string {
  const id = request.authUser?.id;
  if (!id) {
    throw new UnauthorizedError("Sessió caducada o no vàlida", "SESSION_EXPIRED");
  }
  return id;
}

/** El que escriu a OSM: pujar, descartar canvis locals i purgar els que ja no hi són. */
export function registerOsmPushRoutes(app: FastifyInstance): void {
  const typed = app.withTypeProvider<ZodTypeProvider>();

  typed.post(
    "/api/osm/push-sync",
    {
      preHandler: MANAGE_SYNC_OWN_ADF,
      schema: {
        tags: ["osm"],
        summary: "Encua la pujada de tots els canvis pendents a OSM (202)",
        body: adfBodySchema,
      },
    },
    async (request, reply) => {
      const adfId = request.body?.adf_id;
      const log = request.log.child({ module: "osm", operation: "pushSync" });
      const { job, reused } = enqueueOsmPush({
        requestedBy: actorId(request),
        adfId,
        idempotencyKey: readIdempotencyKey(request),
      });
      log.info({ jobId: job.id, adfId, reused }, "Push sync encuat");
      const body: SyncJobResponse = { job };
      return reply.code(202).send(body);
    },
  );

  typed.post(
    "/api/osm/push-selected",
    {
      preHandler: MANAGE_SYNC,
      schema: {
        tags: ["osm"],
        summary: "Encua la pujada dels hidrants seleccionats a OSM (202)",
        body: idsBodySchema,
      },
    },
    async (request, reply) => {
      const ids = request.body?.ids;
      if (!ids || ids.length === 0) {
        throw new BadRequestError("Cal especificar els IDs a pujar");
      }
      const log = request.log.child({ module: "osm", operation: "pushSelected" });
      const { job, reused } = enqueueOsmPush({
        requestedBy: actorId(request),
        ids,
        idempotencyKey: readIdempotencyKey(request),
      });
      log.info(
        { jobId: job.id, count: ids.length, firstIds: ids.slice(0, 3), reused },
        "Push sync seleccionat encuat",
      );
      const body: SyncJobResponse = { job };
      return reply.code(202).send(body);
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
