import { randomUUID } from "node:crypto";
import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";
import {
  federationAnnouncementCreateSchema,
  federationAnnouncementUpdateSchema,
} from "@territoriadf/contracts/federations";

import { FederationAnnouncementsRepository } from "../db/repositories/federationAnnouncementsRepository.js";
import { FederationRepository } from "../db/repositories/federationsRepository.js";
import { NotFoundError } from "../errors.js";
import { requireAuth, requireFederationScope, requirePermission } from "../plugins/authorize.js";
import { audit } from "../services/audit.js";
import { defaultDeps, type ServiceDeps } from "../services/deps.js";
import { notifyFederationAnnouncement } from "../services/federationAnnouncements.js";
import { appBaseUrl } from "../utils/appUrl.js";
import {
  ATTACHMENT_BODY_LIMIT,
  announcementParamsSchema,
  assertAnnouncementVisible,
  decodedAttachment,
  findAnnouncementOrThrow,
  sameAdfIds,
  seesAllAnnouncements,
  targetAdfIds,
} from "./federationAnnouncementShared.js";

const federationParamsSchema = z.object({ id: z.coerce.number().int().positive() });

function assertFederationExists(id: number): void {
  if (!FederationRepository.findById(id)) {
    throw new NotFoundError("Federació no trobada", "FEDERATION_NOT_FOUND");
  }
}

/**
 * Comunicats d'una federació: els llegeixen tots els usuaris de les seves ADFs
 * (els destinats a una ADF concreta només els veuen els d'aquella ADF); l'admin
 * i el rol de federació els veuen tots i els poden crear, editar i esborrar.
 * Cada usuari pot marcar-los com a llegits. Els adjunts viuen a
 * `federationAnnouncementAttachments.ts`.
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
      return reply.send(
        FederationAnnouncementsRepository.findAnnouncements(
          request.params.id,
          seesAllAnnouncements(user) ? undefined : { adfId: user.adf_id },
          user.id,
        ),
      );
    },
  );

  typed.post(
    "/api/federations/:id/announcements",
    {
      preHandler: manage,
      bodyLimit: ATTACHMENT_BODY_LIMIT,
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
      const rawAdfIds = request.body.adf_ids ?? null;
      const adfIds = rawAdfIds === null ? null : targetAdfIds(federation.id, rawAdfIds);
      const attachment = request.body.attachment;
      const decoded = attachment ? decodedAttachment(attachment) : null;
      FederationAnnouncementsRepository.insertAnnouncement(
        {
          id,
          federation_id: federation.id,
          all_adfs: adfIds === null,
          titol: request.body.titol,
          cos: request.body.cos,
          creat_per: user.id,
          creat_at: timestamp,
          actualitzat_at: timestamp,
        },
        adfIds,
      );
      // Qui l'escriu ja l'ha llegit.
      FederationAnnouncementsRepository.markAnnouncementRead(id, user.id, timestamp);
      if (attachment && decoded) {
        FederationAnnouncementsRepository.upsertAnnouncementAttachment({
          announcement_id: id,
          filename: attachment.filename,
          mime_type: attachment.mime_type,
          size: decoded.bytes.length,
          data: decoded.bytes,
          uploaded_at: timestamp,
        });
        audit(request, {
          action: "comunicat.attachment",
          entity: "comunicat",
          entityId: id,
          adfId: adfIds?.[0] ?? null,
          summary: `Adjunt «${attachment.filename}» afegit al comunicat «${request.body.titol}»`,
        });
      }
      audit(request, {
        action: "comunicat.create",
        entity: "comunicat",
        entityId: id,
        adfId: adfIds?.[0] ?? null,
        summary: `Comunicat «${request.body.titol}» creat a «${federation.nom}»`,
      });
      const created = FederationAnnouncementsRepository.findAnnouncementById(id, user.id);
      if (created) {
        await notifyFederationAnnouncement(
          created,
          { federationName: federation.nom, clientBaseUrl: appBaseUrl(request) },
          deps,
        );
      }
      return reply.code(201).send(created);
    },
  );

  typed.patch(
    "/api/federations/:id/announcements/:announcementId",
    {
      preHandler: manage,
      bodyLimit: ATTACHMENT_BODY_LIMIT,
      schema: {
        tags: ["federacions"],
        summary: "Edita un comunicat d'una federació",
        params: announcementParamsSchema,
        body: federationAnnouncementUpdateSchema,
      },
    },
    async (request, reply) => {
      const existing = findAnnouncementOrThrow(request.params.id, request.params.announcementId);
      const user = request.authUser!;
      const { attachment, adf_ids, ...fields } = request.body;
      const changes: {
        titol?: string | undefined;
        cos?: string | undefined;
        adf_ids?: number[] | null;
      } = { ...fields };
      if (adf_ids !== undefined) {
        changes.adf_ids = adf_ids === null ? null : targetAdfIds(request.params.id, adf_ids);
      }
      const existingAdfIds =
        changes.adf_ids === undefined
          ? []
          : FederationAnnouncementsRepository.findAnnouncementAdfIds(existing.id);
      const decoded = attachment ? decodedAttachment(attachment) : null;
      const timestamp = deps.clock.nowIso();
      const updated = FederationAnnouncementsRepository.updateAnnouncement(
        existing.id,
        changes,
        timestamp,
        user.id,
      );
      if (!updated) {
        throw new NotFoundError("Comunicat no trobat", "COMUNICAT_NOT_FOUND");
      }
      if (attachment && decoded) {
        FederationAnnouncementsRepository.upsertAnnouncementAttachment({
          announcement_id: updated.id,
          filename: attachment.filename,
          mime_type: attachment.mime_type,
          size: decoded.bytes.length,
          data: decoded.bytes,
          uploaded_at: timestamp,
        });
        audit(request, {
          action: "comunicat.attachment",
          entity: "comunicat",
          entityId: updated.id,
          adfId: updated.adfs[0]?.id ?? null,
          summary: `Adjunt «${attachment.filename}» afegit al comunicat «${updated.titol}»`,
        });
      }
      audit(request, {
        action: "comunicat.update",
        entity: "comunicat",
        entityId: updated.id,
        adfId: updated.adfs[0]?.id ?? null,
        summary: `Comunicat «${updated.titol}» actualitzat`,
      });
      const saved = FederationAnnouncementsRepository.findAnnouncementById(updated.id, user.id);
      const adfsChanged =
        changes.adf_ids !== undefined &&
        (changes.adf_ids === null
          ? !existing.all_adfs
          : existing.all_adfs || !sameAdfIds(changes.adf_ids, existingAdfIds));
      const changed =
        (changes.titol !== undefined && changes.titol !== existing.titol) ||
        (changes.cos !== undefined && changes.cos !== existing.cos) ||
        adfsChanged ||
        attachment !== undefined;
      const federation = changed ? FederationRepository.findById(request.params.id) : null;
      if (changed && federation && saved) {
        await notifyFederationAnnouncement(
          saved,
          { federationName: federation.nom, clientBaseUrl: appBaseUrl(request), updated: true },
          deps,
        );
      }
      return reply.send(saved ?? updated);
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
      const adfId =
        FederationAnnouncementsRepository.findAnnouncementAdfIds(existing.id)[0] ?? null;
      FederationAnnouncementsRepository.deleteAnnouncement(existing.id);
      audit(request, {
        action: "comunicat.delete",
        entity: "comunicat",
        entityId: existing.id,
        adfId,
        summary: `Comunicat «${existing.titol}» esborrat`,
      });
      return reply.code(204).send();
    },
  );

  typed.post(
    "/api/federations/:id/announcements/read-all",
    {
      preHandler: [requireAuth, requireFederationScope()],
      schema: {
        tags: ["federacions"],
        summary: "Marca com a llegits tots els comunicats visibles de la federació",
        params: federationParamsSchema,
      },
    },
    async (request, reply) => {
      assertFederationExists(request.params.id);
      const user = request.authUser!;
      FederationAnnouncementsRepository.markAllAnnouncementsRead(
        request.params.id,
        seesAllAnnouncements(user) ? undefined : { adfId: user.adf_id },
        user.id,
        deps.clock.nowIso(),
      );
      return reply.code(204).send();
    },
  );

  typed.post(
    "/api/federations/:id/announcements/:announcementId/read",
    {
      preHandler: [requireAuth, requireFederationScope()],
      schema: {
        tags: ["federacions"],
        summary: "Marca un comunicat com a llegit per a l'usuari de la sessió",
        params: announcementParamsSchema,
      },
    },
    async (request, reply) => {
      const existing = findAnnouncementOrThrow(request.params.id, request.params.announcementId);
      const user = request.authUser!;
      assertAnnouncementVisible(user, existing);
      FederationAnnouncementsRepository.markAnnouncementRead(
        existing.id,
        user.id,
        deps.clock.nowIso(),
      );
      return reply.code(204).send();
    },
  );
}
