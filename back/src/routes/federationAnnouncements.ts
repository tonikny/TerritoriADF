import { randomUUID } from "node:crypto";
import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";
import {
  federationAnnouncementCreateSchema,
  federationAnnouncementUpdateSchema,
} from "@territoriadf/contracts/federations";

import { AdfsRepository } from "../db/repositories/adfsRepository.js";
import { FederationRepository } from "../db/repositories/federationsRepository.js";
import { BadRequestError, NotFoundError } from "../errors.js";
import { requireAuth, requireFederationScope, requirePermission } from "../plugins/authorize.js";
import { audit } from "../services/audit.js";
import { defaultDeps, type ServiceDeps } from "../services/deps.js";

const federationParamsSchema = z.object({ id: z.coerce.number().int().positive() });
const announcementParamsSchema = z.object({
  id: z.coerce.number().int().positive(),
  announcementId: z.string().min(1),
});

function assertFederationExists(id: number): void {
  if (!FederationRepository.findById(id)) {
    throw new NotFoundError("Federació no trobada", "FEDERATION_NOT_FOUND");
  }
}

function findAnnouncementOrThrow(federationId: number, announcementId: string) {
  const existing = FederationRepository.findAnnouncementById(announcementId);
  if (!existing || existing.federation_id !== federationId) {
    throw new NotFoundError("Comunicat no trobat", "COMUNICAT_NOT_FOUND");
  }
  return existing;
}

/**
 * Valida l'ADF destinatària d'un comunicat: `null` vol dir tota la federació i
 * un id només és vàlid si aquella ADF pertany a la federació.
 */
function targetAdfId(federationId: number, raw: number | null | undefined): number | null {
  if (raw === undefined || raw === null) {
    return null;
  }
  if (AdfsRepository.findFederationId(raw) !== federationId) {
    throw new BadRequestError("L'ADF destinatària no és de la federació");
  }
  return raw;
}

/**
 * Comunicats d'una federació: els llegeixen tots els usuaris de les seves ADFs
 * (els destinats a una ADF concreta només els veuen els d'aquella ADF); l'admin
 * i el rol de federació els veuen tots i els poden crear, editar i esborrar.
 */
export function registerFederationAnnouncementRoutes(
  app: FastifyInstance,
  deps: ServiceDeps = defaultDeps,
): void {
  const typed = app.withTypeProvider<ZodTypeProvider>();
  const manage = [
    requireAuth,
    requirePermission("manage_federation_announcements"),
    requireFederationScope({ memberOnly: true }),
  ];

  typed.get(
    "/api/federations/:id/announcements",
    {
      preHandler: [requireAuth, requireFederationScope()],
      schema: {
        tags: ["federacions"],
        summary: "Comunicats d'una federació",
        params: federationParamsSchema,
      },
    },
    async (request, reply) => {
      assertFederationExists(request.params.id);
      const user = request.authUser!;
      const seesAll = user.role === "admin" || user.federation_role === "federacio";
      return reply.send(
        seesAll
          ? FederationRepository.findAnnouncements(request.params.id)
          : FederationRepository.findAnnouncements(request.params.id, { adfId: user.adf_id }),
      );
    },
  );

  typed.post(
    "/api/federations/:id/announcements",
    {
      preHandler: manage,
      schema: {
        tags: ["federacions"],
        summary: "Crea un comunicat dins una federació",
        params: federationParamsSchema,
        body: federationAnnouncementCreateSchema,
      },
    },
    async (request, reply) => {
      const federation = FederationRepository.findById(request.params.id);
      if (!federation) {
        throw new NotFoundError("Federació no trobada", "FEDERATION_NOT_FOUND");
      }
      const user = request.authUser!;
      const timestamp = deps.clock.nowIso();
      const id = randomUUID();
      const adfId = targetAdfId(federation.id, request.body.adf_id);
      FederationRepository.insertAnnouncement({
        id,
        federation_id: federation.id,
        adf_id: adfId,
        titol: request.body.titol,
        cos: request.body.cos,
        creat_per: user.id,
        creat_at: timestamp,
        actualitzat_at: timestamp,
      });
      audit(request, {
        action: "comunicat.create",
        entity: "comunicat",
        entityId: id,
        adfId,
        summary: `Comunicat «${request.body.titol}» creat a «${federation.nom}»`,
      });
      return reply.code(201).send(FederationRepository.findAnnouncementById(id));
    },
  );

  typed.patch(
    "/api/federations/:id/announcements/:announcementId",
    {
      preHandler: manage,
      schema: {
        tags: ["federacions"],
        summary: "Edita un comunicat d'una federació",
        params: announcementParamsSchema,
        body: federationAnnouncementUpdateSchema,
      },
    },
    async (request, reply) => {
      const existing = findAnnouncementOrThrow(request.params.id, request.params.announcementId);
      const changes = { ...request.body };
      if (request.body.adf_id !== undefined) {
        changes.adf_id = targetAdfId(request.params.id, request.body.adf_id);
      }
      const updated = FederationRepository.updateAnnouncement(
        existing.id,
        changes,
        deps.clock.nowIso(),
      );
      if (!updated) {
        throw new NotFoundError("Comunicat no trobat", "COMUNICAT_NOT_FOUND");
      }
      audit(request, {
        action: "comunicat.update",
        entity: "comunicat",
        entityId: updated.id,
        adfId: updated.adf_id ?? null,
        summary: `Comunicat «${updated.titol}» actualitzat`,
      });
      return reply.send(updated);
    },
  );

  typed.delete(
    "/api/federations/:id/announcements/:announcementId",
    {
      preHandler: manage,
      schema: {
        tags: ["federacions"],
        summary: "Esborra un comunicat d'una federació",
        params: announcementParamsSchema,
      },
    },
    async (request, reply) => {
      const existing = findAnnouncementOrThrow(request.params.id, request.params.announcementId);
      FederationRepository.deleteAnnouncement(existing.id);
      audit(request, {
        action: "comunicat.delete",
        entity: "comunicat",
        entityId: existing.id,
        adfId: existing.adf_id ?? null,
        summary: `Comunicat «${existing.titol}» esborrat`,
      });
      return reply.code(204).send();
    },
  );
}
