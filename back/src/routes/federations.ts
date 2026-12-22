import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";
import {
  federationInputSchema,
  federationMemberInputSchema,
  federationUpdateSchema,
  type MyFederationResponse,
} from "@territoriadf/contracts/federations";

import { AdfsRepository } from "../db/repositories/adfsRepository.js";
import { FederationAnnouncementsRepository } from "../db/repositories/federationAnnouncementsRepository.js";
import { FederationRepository } from "../db/repositories/federationsRepository.js";
import { UsersRepository } from "../db/repositories/usersRepository.js";
import { BadRequestError, ConflictError, NotFoundError } from "../errors.js";
import { requireAuth, requirePermission } from "../plugins/authorize.js";
import { audit } from "../services/audit.js";

const idParamsSchema = z.object({ id: z.coerce.number().int().positive() });
const memberParamsSchema = z.object({
  id: z.coerce.number().int().positive(),
  userId: z.string().min(1),
});

function findFederationOrThrow(id: number) {
  const federation = FederationRepository.findById(id);
  if (!federation) {
    throw new NotFoundError("Federació no trobada", "FEDERATION_NOT_FOUND");
  }
  return federation;
}

function detailsOrThrow(id: number) {
  const federation = FederationRepository.findDetailed(id);
  if (!federation) {
    throw new NotFoundError("Federació no trobada", "FEDERATION_NOT_FOUND");
  }
  return federation;
}

/**
 * Federacions d'ADFs: CRUD i gestió de membres (només admin) i consulta de la
 * federació de la pròpia sessió. Els comunicats viuen a
 * `federationAnnouncements.ts`.
 */
export function registerFederationRoutes(app: FastifyInstance): void {
  const typed = app.withTypeProvider<ZodTypeProvider>();
  const adminOnly = [requireAuth, requirePermission("manage_federations")];

  typed.get(
    "/api/federation",
    {
      preHandler: [requireAuth],
      schema: {
        tags: ["federacions"],
        summary: "Federació de l'usuari de la sessió",
      },
    },
    async (request, reply) => {
      const user = request.authUser!;
      if (user.federation_id === null) {
        const body: MyFederationResponse = { federation: null, unread_announcements: 0 };
        return reply.send(body);
      }
      const federation = FederationRepository.findById(user.federation_id);
      if (!federation) {
        const body: MyFederationResponse = { federation: null, unread_announcements: 0 };
        return reply.send(body);
      }
      const seesAll = user.role === "admin" || user.federation_role === "federacio";
      const body: MyFederationResponse = {
        federation: {
          id: federation.id,
          nom: federation.nom,
          adfs: FederationRepository.findAdfs(federation.id),
        },
        unread_announcements: FederationAnnouncementsRepository.countUnreadAnnouncements(
          federation.id,
          seesAll ? undefined : { adfId: user.adf_id },
          user.id,
        ),
      };
      return reply.send(body);
    },
  );

  typed.get(
    "/api/federations",
    {
      preHandler: adminOnly,
      schema: {
        tags: ["federacions"],
        summary: "Llista de federacions amb ADFs i membres (només admin)",
      },
    },
    async (_request, reply) => reply.send(FederationRepository.findAllDetailed()),
  );

  typed.post(
    "/api/federations",
    {
      preHandler: adminOnly,
      schema: {
        tags: ["federacions"],
        summary: "Crea una federació i li assigna ADFs (només admin)",
        body: federationInputSchema,
      },
    },
    async (request, reply) => {
      const { nom, adf_ids } = request.body;
      const unique = adf_ids === undefined ? [] : [...new Set(adf_ids)];
      if (adf_ids !== undefined) {
        const existingIds = AdfsRepository.findExistingIds(unique);
        const missing = unique.filter((id) => !existingIds.includes(id));
        if (missing.length > 0) {
          throw new BadRequestError(`ADFs inexistents: ${missing.join(", ")}`);
        }
        const conflicts = FederationRepository.findConflictingAdfIds(unique, null);
        if (conflicts.length > 0) {
          throw new ConflictError(
            `Aquestes ADFs ja pertanyen a una altra federació: ${conflicts.join(", ")}`,
            "FEDERATION_ADF_CONFLICT",
          );
        }
      }
      const created = FederationRepository.create(nom);
      if (adf_ids !== undefined) {
        FederationRepository.setAdfs(created.id, unique);
      }
      audit(request, {
        action: "federacio.create",
        entity: "federacio",
        entityId: created.id,
        adfId: null,
        summary: `Federació «${created.nom}» creada`,
      });
      return reply.code(201).send(detailsOrThrow(created.id));
    },
  );

  typed.put(
    "/api/federations/:id",
    {
      preHandler: adminOnly,
      schema: {
        tags: ["federacions"],
        summary: "Modifica una federació i les seves ADFs (només admin)",
        params: idParamsSchema,
        body: federationUpdateSchema,
      },
    },
    async (request, reply) => {
      const existing = findFederationOrThrow(request.params.id);
      const { nom, adf_ids } = request.body;

      if (adf_ids !== undefined) {
        const unique = [...new Set(adf_ids)];
        const existingIds = AdfsRepository.findExistingIds(unique);
        const missing = unique.filter((id) => !existingIds.includes(id));
        if (missing.length > 0) {
          throw new BadRequestError(`ADFs inexistents: ${missing.join(", ")}`);
        }
        const conflicts = FederationRepository.findConflictingAdfIds(unique, existing.id);
        if (conflicts.length > 0) {
          throw new ConflictError(
            `Aquestes ADFs ja pertanyen a una altra federació: ${conflicts.join(", ")}`,
            "FEDERATION_ADF_CONFLICT",
          );
        }
        FederationRepository.setAdfs(existing.id, unique);
      }

      if (nom !== undefined && nom !== existing.nom) {
        FederationRepository.update(existing.id, nom);
      }

      const changes = [
        nom !== undefined && nom !== existing.nom ? `nom «${nom}»` : null,
        adf_ids !== undefined ? "ADFs" : null,
      ].filter((change) => change !== null);
      audit(request, {
        action: "federacio.update",
        entity: "federacio",
        entityId: existing.id,
        adfId: null,
        summary: `Federació «${existing.nom}»: ${changes.length > 0 ? changes.join(", ") : "sense canvis"}`,
      });
      return reply.send(detailsOrThrow(existing.id));
    },
  );

  typed.delete(
    "/api/federations/:id",
    {
      preHandler: adminOnly,
      schema: {
        tags: ["federacions"],
        summary: "Esborra una federació (només admin)",
        params: idParamsSchema,
      },
    },
    async (request, reply) => {
      const existing = findFederationOrThrow(request.params.id);
      audit(request, {
        action: "federacio.delete",
        entity: "federacio",
        entityId: existing.id,
        adfId: null,
        summary: `Federació «${existing.nom}» esborrada`,
      });
      FederationRepository.delete(existing.id);
      return reply.code(204).send();
    },
  );

  typed.post(
    "/api/federations/:id/members",
    {
      preHandler: adminOnly,
      schema: {
        tags: ["federacions"],
        summary: "Assigna el rol de federació a un usuari (només admin)",
        params: idParamsSchema,
        body: federationMemberInputSchema,
      },
    },
    async (request, reply) => {
      const federation = findFederationOrThrow(request.params.id);
      const target = UsersRepository.findScopeById(request.body.user_id);
      if (!target) {
        throw new BadRequestError("Usuari no trobat");
      }
      if (
        target.adf_id === null ||
        AdfsRepository.findFederationId(target.adf_id) !== federation.id
      ) {
        throw new BadRequestError("L'usuari ha de ser d'una ADF de la federació");
      }
      if (FederationRepository.findMemberByUserId(target.id)) {
        throw new ConflictError("L'usuari ja té un rol de federació", "FEDERATION_MEMBER_CONFLICT");
      }
      FederationRepository.addMember(federation.id, target.id);
      const targetUser = UsersRepository.findById(target.id);
      audit(request, {
        action: "federacio.member_add",
        entity: "federacio",
        entityId: federation.id,
        adfId: target.adf_id,
        summary: `Rol de federació assignat a ${targetUser?.username ?? target.id}`,
      });
      return reply.code(201).send({
        user_id: target.id,
        federation_id: federation.id,
        role: "federacio",
      });
    },
  );

  typed.delete(
    "/api/federations/:id/members/:userId",
    {
      preHandler: adminOnly,
      schema: {
        tags: ["federacions"],
        summary: "Retira el rol de federació a un usuari (només admin)",
        params: memberParamsSchema,
      },
    },
    async (request, reply) => {
      const federation = findFederationOrThrow(request.params.id);
      const member = FederationRepository.findMemberByUserId(request.params.userId);
      if (!member || member.federation_id !== federation.id) {
        throw new NotFoundError("Membre de federació no trobat", "FEDERATION_MEMBER_NOT_FOUND");
      }
      const target = UsersRepository.findById(request.params.userId);
      FederationRepository.removeMember(federation.id, request.params.userId);
      audit(request, {
        action: "federacio.member_remove",
        entity: "federacio",
        entityId: federation.id,
        adfId: target?.adf_id ?? null,
        summary: `Rol de federació retirat a ${target?.username ?? request.params.userId}`,
      });
      return reply.code(204).send();
    },
  );
}
