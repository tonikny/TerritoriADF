import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { federationAnnouncementAttachmentSchema } from "@territoriadf/contracts/federations";

import { FederationAnnouncementsRepository } from "../db/repositories/federationAnnouncementsRepository.js";
import { FederationRepository } from "../db/repositories/federationsRepository.js";
import { BadRequestError, NotFoundError } from "../errors.js";
import { requireAuth, requireFederationScope, requirePermission } from "../plugins/authorize.js";
import { audit } from "../services/audit.js";
import { defaultDeps, type ServiceDeps } from "../services/deps.js";
import { notifyFederationAnnouncement } from "../services/federationAnnouncements.js";
import { decodeAttachment } from "../services/federationAttachments.js";
import { appBaseUrl } from "../utils/appUrl.js";
import {
  ATTACHMENT_BODY_LIMIT,
  announcementParamsSchema,
  assertAnnouncementVisible,
  findAnnouncementOrThrow,
} from "./federationAnnouncementShared.js";

/** Adjunt d'un comunicat: pujar/substituir, descarregar i esborrar. */
export function registerFederationAnnouncementAttachmentRoutes(
  app: FastifyInstance,
  deps: ServiceDeps = defaultDeps,
): void {
  const typed = app.withTypeProvider<ZodTypeProvider>();
  const manage = [
    requireAuth,
    requirePermission("manage_federation_announcements"),
    requireFederationScope({ memberOnly: true }),
  ];

  typed.put(
    "/api/federations/:id/announcements/:announcementId/attachment",
    {
      preHandler: manage,
      bodyLimit: ATTACHMENT_BODY_LIMIT,
      schema: {
        tags: ["federacions"],
        summary: "Puja o substitueix l'adjunt d'un comunicat (PDF o imatge)",
        params: announcementParamsSchema,
        body: federationAnnouncementAttachmentSchema,
      },
    },
    async (request, reply) => {
      const existing = findAnnouncementOrThrow(request.params.id, request.params.announcementId);
      const decoded = decodeAttachment(request.body.data_base64, request.body.mime_type);
      if ("error" in decoded) {
        throw new BadRequestError(decoded.error);
      }
      FederationAnnouncementsRepository.upsertAnnouncementAttachment({
        announcement_id: existing.id,
        filename: request.body.filename,
        mime_type: request.body.mime_type,
        size: decoded.bytes.length,
        data: decoded.bytes,
        uploaded_at: deps.clock.nowIso(),
      });
      audit(request, {
        action: "comunicat.attachment",
        entity: "comunicat",
        entityId: existing.id,
        adfId: FederationAnnouncementsRepository.findAnnouncementAdfIds(existing.id)[0] ?? null,
        summary: `Adjunt «${request.body.filename}» afegit al comunicat «${existing.titol}»`,
      });
      const updated = FederationAnnouncementsRepository.findAnnouncementById(
        existing.id,
        request.authUser!.id,
      );
      const federation = FederationRepository.findById(existing.federation_id);
      if (updated && federation) {
        await notifyFederationAnnouncement(
          updated,
          { federationName: federation.nom, clientBaseUrl: appBaseUrl(request), updated: true },
          deps,
        );
      }
      return reply.send(updated);
    },
  );

  typed.get(
    "/api/federations/:id/announcements/:announcementId/attachment",
    {
      preHandler: [requireAuth, requireFederationScope()],
      schema: {
        tags: ["federacions"],
        summary: "Descarrega l'adjunt d'un comunicat",
        params: announcementParamsSchema,
      },
    },
    async (request, reply) => {
      const existing = findAnnouncementOrThrow(request.params.id, request.params.announcementId);
      assertAnnouncementVisible(request.authUser!, existing);
      const attachment = FederationAnnouncementsRepository.findAnnouncementAttachment(existing.id);
      if (!attachment) {
        throw new NotFoundError("Adjunt no trobat", "ATTACHMENT_NOT_FOUND");
      }
      const safeName = attachment.filename.replace(/["\r\n]/g, "_");
      return reply
        .header("Content-Type", attachment.mime_type)
        .header("Content-Disposition", `inline; filename="${safeName}"`)
        .header("Content-Length", String(attachment.size))
        .header("X-Content-Type-Options", "nosniff")
        .header("Cache-Control", "private, no-store")
        .send(attachment.data);
    },
  );

  typed.delete(
    "/api/federations/:id/announcements/:announcementId/attachment",
    {
      preHandler: manage,
      schema: {
        tags: ["federacions"],
        summary: "Esborra l'adjunt d'un comunicat",
        params: announcementParamsSchema,
      },
    },
    async (request, reply) => {
      const existing = findAnnouncementOrThrow(request.params.id, request.params.announcementId);
      if (FederationAnnouncementsRepository.deleteAnnouncementAttachment(existing.id) === 0) {
        throw new NotFoundError("Adjunt no trobat", "ATTACHMENT_NOT_FOUND");
      }
      audit(request, {
        action: "comunicat.attachment",
        entity: "comunicat",
        entityId: existing.id,
        adfId: FederationAnnouncementsRepository.findAnnouncementAdfIds(existing.id)[0] ?? null,
        summary: `Adjunt del comunicat «${existing.titol}» esborrat`,
      });
      const updated = FederationAnnouncementsRepository.findAnnouncementById(
        existing.id,
        request.authUser!.id,
      );
      const federation = FederationRepository.findById(existing.federation_id);
      if (updated && federation) {
        await notifyFederationAnnouncement(
          updated,
          { federationName: federation.nom, clientBaseUrl: appBaseUrl(request), updated: true },
          deps,
        );
      }
      return reply.code(204).send();
    },
  );
}
