import { randomUUID } from "node:crypto";
import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";
import {
  puntInteresCreateSchema,
  puntInteresUpdateSchema,
  puntsInteresQuerySchema,
  type PuntInteres,
  type PuntInteresUpdate,
} from "@territoriadf/contracts/puntsInteres";

import { PuntsInteresRepository } from "../db/repositories/puntsInteresRepository.js";
import { BadRequestError, NotFoundError } from "../errors.js";
import {
  ADF_FROM_QUERY,
  ADF_FROM_QUERY_OR_BODY,
  requireAdfScope,
  requireAuth,
  requireComputedPermission,
  requirePermission,
} from "../plugins/authorize.js";
import {
  assertPuntInteresManageable,
  assertPuntInteresVisibilityChange,
  assertPuntInteresVisible,
  findPuntInteresOrThrow,
  puntInteresChanges,
} from "../services/puntInteresPolicy.js";
import { audit } from "../services/audit.js";
import { defaultDeps, type ServiceDeps } from "../services/deps.js";

const idParamsSchema = z.object({ id: z.string().min(1) });
const adfQuerySchema = z.object({ adf: z.coerce.number().int().positive().optional() });

export function registerPuntInteresRoutes(
  app: FastifyInstance,
  deps: ServiceDeps = defaultDeps,
): void {
  const typed = app.withTypeProvider<ZodTypeProvider>();

  typed.get(
    "/api/punts-interes",
    {
      preHandler: [
        requireAuth,
        requirePermission("view_punts_interes"),
        requireAdfScope(ADF_FROM_QUERY, { required: true }),
      ],
      schema: {
        tags: ["punts-interes"],
        summary: "Punts d'interès d'una ADF i els compartits d'altres",
        querystring: puntsInteresQuerySchema,
      },
    },
    async (request, reply) => {
      const adfId = request.query.adf;
      if (!adfId) {
        throw new BadRequestError("No s'ha pogut identificar l'ADF", "ADF_NOT_IDENTIFIED");
      }
      return reply.send(PuntsInteresRepository.findByAdf(adfId, request.query.tipus));
    },
  );

  typed.get(
    "/api/punts-interes/:id",
    {
      preHandler: [requireAuth, requirePermission("view_punts_interes")],
      schema: {
        tags: ["punts-interes"],
        summary: "Detall d'un punt d'interès",
        params: idParamsSchema,
      },
    },
    async (request, reply) => {
      const user = request.authUser!;
      const punt = findPuntInteresOrThrow(request.params.id);
      assertPuntInteresVisible(punt, user);
      return reply.send(punt);
    },
  );

  typed.post(
    "/api/punts-interes",
    {
      preHandler: [
        requireAuth,
        requireComputedPermission((request) =>
          (request.body as { visibilitat?: unknown } | undefined)?.visibilitat === "TOTES_ADFS"
            ? "publish_punt_interes"
            : null,
        ),
        requirePermission("create_punt_interes"),
        requireAdfScope(ADF_FROM_QUERY_OR_BODY, { required: true }),
      ],
      schema: {
        tags: ["punts-interes"],
        summary: "Crea un punt d'interès",
        querystring: adfQuerySchema,
        body: puntInteresCreateSchema,
      },
    },
    async (request, reply) => {
      const user = request.authUser!;
      const adfId = request.query.adf ?? request.body.adf_id ?? user.adf_id;
      if (!adfId) {
        throw new BadRequestError("No s'ha pogut identificar l'ADF", "ADF_NOT_IDENTIFIED");
      }
      const timestamp = deps.clock.nowIso();
      const punt: PuntInteres = {
        id: randomUUID(),
        adf_id: adfId,
        titol: request.body.titol,
        descripcio: request.body.descripcio ?? null,
        tipus: request.body.tipus,
        lat: request.body.lat,
        lon: request.body.lon,
        visibilitat: request.body.visibilitat ?? "ADF_PRIVADA",
        creat_per: user.id,
        creat_at: timestamp,
        actualitzat_at: timestamp,
      };
      PuntsInteresRepository.insert(punt);
      audit(request, {
        action: "punt_interes.create",
        entity: "punt_interes",
        entityId: punt.id,
        adfId: punt.adf_id,
        summary: `Punt d'interès «${punt.titol}» creat (${punt.tipus})`,
        details: puntInteresChanges(null, punt),
      });
      return reply.code(201).send(punt);
    },
  );

  typed.patch(
    "/api/punts-interes/:id",
    {
      preHandler: [
        requireAuth,
        requirePermission("edit_punt_interes"),
        requireAdfScope(ADF_FROM_QUERY_OR_BODY),
      ],
      schema: {
        tags: ["punts-interes"],
        summary: "Edita un punt d'interès",
        params: idParamsSchema,
        querystring: adfQuerySchema,
        body: puntInteresUpdateSchema,
      },
    },
    async (request, reply) => {
      const user = request.authUser!;
      const existing = findPuntInteresOrThrow(request.params.id);
      assertPuntInteresManageable(existing, user);
      const body: Partial<PuntInteresUpdate> = request.body;
      if (body.visibilitat !== undefined) {
        assertPuntInteresVisibilityChange(existing, body.visibilitat, user);
      }
      const updated = PuntsInteresRepository.update(existing.id, body, deps.clock.nowIso());
      if (!updated) {
        throw new NotFoundError("Punt d'interès no trobat", "PUNT_INTERES_NOT_FOUND");
      }
      audit(request, {
        action: "punt_interes.update",
        entity: "punt_interes",
        entityId: updated.id,
        adfId: updated.adf_id,
        summary: `Punt d'interès «${updated.titol}» actualitzat`,
        details: puntInteresChanges(existing, updated),
      });
      return reply.send(updated);
    },
  );

  typed.delete(
    "/api/punts-interes/:id",
    {
      preHandler: [
        requireAuth,
        requirePermission("delete_punt_interes"),
        requireAdfScope(ADF_FROM_QUERY_OR_BODY),
      ],
      schema: {
        tags: ["punts-interes"],
        summary: "Esborra un punt d'interès",
        params: idParamsSchema,
        querystring: adfQuerySchema,
      },
    },
    async (request, reply) => {
      const user = request.authUser!;
      const existing = findPuntInteresOrThrow(request.params.id);
      assertPuntInteresManageable(existing, user);
      PuntsInteresRepository.delete(existing.id);
      audit(request, {
        action: "punt_interes.delete",
        entity: "punt_interes",
        entityId: existing.id,
        adfId: existing.adf_id,
        summary: `Punt d'interès «${existing.titol}» esborrat`,
      });
      return reply.code(204).send();
    },
  );
}
