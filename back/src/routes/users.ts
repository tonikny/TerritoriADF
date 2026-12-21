import type { AccessLink, CreatedUser, ManagedUser } from "@territoriadf/contracts/users";
import bcrypt from "bcryptjs";
import { randomBytes, randomUUID } from "node:crypto";
import type { FastifyInstance, FastifyRequest } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";

import { AdfsRepository } from "../db/repositories/adfsRepository.js";
import { FederationRepository } from "../db/repositories/federationsRepository.js";
import { MonitoringRepository } from "../db/repositories/monitoringRepository.js";
import { MqttUsersRepository } from "../db/repositories/mqttUsersRepository.js";
import { UsersRepository, type UserUpdate } from "../db/repositories/usersRepository.js";
import { BadRequestError } from "../errors.js";
import { hasPermission, ROLES } from "../permissions.js";
import {
  requireAuth,
  requireBodyRolePermission,
  requirePermission,
  requireTargetUserScope,
  requireUsernameAdfScope,
} from "../plugins/authorize.js";
import {
  ACCESS_TTL_NEW_USER_MS,
  ACCESS_TTL_RESET_MS,
  issueAccessToken,
} from "../services/accessTokens.js";
import { audit } from "../services/audit.js";
import { createMqttUser, deleteMqttUser, mqttNameFor } from "../services/mqtt.js";
import { appBaseUrl } from "../utils/appUrl.js";
import { decrypt } from "../utils/crypto.js";
import { adfIdFromUsername, USERNAME_MESSAGE, USERNAME_RE } from "../utils/identifiers.js";

const MISSING_FIELDS = "Falten camps: username, role";

function adfExists(adfId: number): boolean {
  return AdfsRepository.exists(adfId);
}

/**
 * Enllaç d'accés d'un sol ús. El token en clar només surt en aquesta resposta: a la BD
 * queda el hash, o sigui que si l'enllaç es perd cal generar-ne un de nou.
 */
function accessPayload(
  request: FastifyRequest,
  userId: string,
  ttlMs: number,
): Pick<AccessLink, "access_url" | "access_expires_at"> {
  const { token, expires_at } = issueAccessToken(userId, ttlMs);
  return { access_url: `${appBaseUrl(request)}/acces/${token}`, access_expires_at: expires_at };
}

/** Manté la identitat MQTT (client DynSec + mqtt_users) alineada amb el nom d'usuari
 *  quan es re-num amb el username d'un usuari amb OwnTracks activat. */
async function propagateMqttRename(userId: string, newUsername: string): Promise<void> {
  const row = MqttUsersRepository.findByUserId(userId);
  const newMqName = mqttNameFor(newUsername);
  if (!row || row.mqtt_username === newMqName) {
    return;
  }
  const oldUsername = row.mqtt_username;
  if (oldUsername && row.mqtt_password_enc) {
    const password = decrypt(row.mqtt_password_enc);
    if (password) {
      try {
        await createMqttUser(newMqName, password);
      } catch {
        /* MQTT no disponible; es re-cread a la propera baixada de config */
      }
      try {
        await deleteMqttUser(oldUsername);
      } catch {
        /* client antic podria no existir a DynSec */
      }
    }
  }
  MqttUsersRepository.update(row.id, { mqtt_username: newMqName });
}

const roleSchema = z
  .enum(ROLES, {
    error: (issue) =>
      issue.input === undefined ? MISSING_FIELDS : `Rol invàlid: ${String(issue.input)}`,
  })
  .describe("Rol de l'usuari");

const usernameSchema = z
  .string({
    error: (issue) => (issue.input === undefined ? MISSING_FIELDS : USERNAME_MESSAGE),
  })
  .regex(USERNAME_RE, USERNAME_MESSAGE)
  .describe("Nom d'usuari: XXX/YYY o XXX/GI/YYY (3 dígits)");

const createBodySchema = z.object({
  username: usernameSchema,
  role: roleSchema,
});

const updateBodySchema = z.object({
  username: usernameSchema.optional().describe("Nou nom d'usuari (opcional)"),
  role: roleSchema.optional(),
});

const paramsSchema = z.object({
  id: z.string().describe("ID de l'usuari"),
});

/**
 * CRUD d'usuaris.
 *
 * L'esquema és el contracte: username amb format `XXX/YYY` o `XXX/GI/YYY`, rol
 * dins de `ROLES` i camps obligatoris a l'alta. L'autorització és declarativa:
 * `manage_users` (admin i coordinador) més els guards d'abast.
 */
export function registerUserRoutes(app: FastifyInstance): void {
  const typed = app.withTypeProvider<ZodTypeProvider>();

  const manage = [requireAuth, requirePermission("manage_users")];

  // GET /api/users: abast global (`manage_all_users`) o només la pròpia ADF.
  typed.get(
    "/api/users",
    {
      preHandler: manage,
      schema: { tags: ["users"], summary: "Llista d'usuaris (abast segons el rol)" },
    },
    async (request, reply) => {
      const user = request.authUser!;

      if (hasPermission(user.role, "manage_all_users")) {
        const rows: ManagedUser[] = UsersRepository.findAllPublic();
        return reply.send(rows);
      }

      // Un coordinador sense ADF no té res a llistar: és una dada inconsistent a la BD.
      if (user.adf_id === null) {
        return reply.send([]);
      }

      const rows: ManagedUser[] = UsersRepository.findPublicByAdf(user.adf_id);
      return reply.send(rows);
    },
  );

  // POST /api/users: crear usuari personal.
  typed.post(
    "/api/users",
    {
      preHandler: [
        ...manage,
        requireUsernameAdfScope,
        requireBodyRolePermission("manage_all_users"),
      ],
      schema: {
        tags: ["users"],
        summary: "Crea un usuari i retorna l'enllaç d'accés (un sol ús)",
        body: createBodySchema,
      },
    },
    async (request, reply) => {
      const { username, role } = request.body;
      const adfId = adfIdFromUsername(username);

      if (!adfExists(adfId)) {
        throw new BadRequestError(`L'ADF ${adfId} no existeix`);
      }
      if (UsersRepository.usernameExists(username)) {
        throw new BadRequestError(`El nom d'usuari ${username} ja existeix`);
      }

      const id = randomUUID();
      // Contrasenya aleatòria que ningú no coneix: l'usuari entra per l'enllaç d'accés i hi
      // tria la seva, així el coordinador no arriba a saber mai la contrasenya de ningú.
      const hash = await bcrypt.hash(randomBytes(32).toString("hex"), 10);
      UsersRepository.create({ id, username, password_hash: hash, adf_id: adfId, role });

      const row = UsersRepository.findPublicById(id);
      if (!row) {
        throw new Error(`Usuari ${id} no trobat després de crear-lo`);
      }
      audit(request, {
        action: "usuari.create",
        entity: "usuari",
        entityId: id,
        adfId,
        summary: `Usuari ${username} (${role}) creat`,
      });
      const created: CreatedUser = {
        ...row,
        ...accessPayload(request, id, ACCESS_TTL_NEW_USER_MS),
      };
      return reply.code(201).send(created);
    },
  );

  // PUT /api/users/:id: editar rol, contrasenya (reset) o username.
  typed.put(
    "/api/users/:id",
    {
      preHandler: [
        ...manage,
        requireTargetUserScope({ denySelf: true }),
        requireUsernameAdfScope,
        requireBodyRolePermission("manage_all_users"),
      ],
      schema: {
        tags: ["users"],
        summary: "Edita el rol i/o el nom d'usuari",
        params: paramsSchema,
        body: updateBodySchema,
      },
    },
    async (request, reply) => {
      const targetId = request.params.id;
      const { username, role } = request.body;

      const target = UsersRepository.findById(targetId);
      if (!target) {
        throw new BadRequestError("Usuari no trobat");
      }

      const updates: UserUpdate = {};

      if (username !== undefined) {
        const adfId = adfIdFromUsername(username);
        if (!adfExists(adfId)) {
          throw new BadRequestError(`L'ADF ${adfId} no existeix`);
        }
        if (UsersRepository.usernameTakenByOther(username, targetId)) {
          throw new BadRequestError(`El nom d'usuari ${username} ja existeix`);
        }
        updates.username = username;
        updates.adf_id = adfId;
      }

      if (role !== undefined) {
        updates.role = role;
      }

      UsersRepository.update(targetId, updates);
      if (updates.adf_id !== undefined) {
        FederationRepository.removeMemberIfAdfChanged(targetId);
      }
      if (username !== undefined && username !== target.username) {
        await propagateMqttRename(targetId, username);
      }

      const changes = [
        username !== undefined && username !== target.username
          ? `nom ${target.username} → ${username}`
          : null,
        role !== undefined && role !== target.role ? `rol ${target.role} → ${role}` : null,
      ].filter((change) => change !== null);
      audit(request, {
        action: "usuari.update",
        entity: "usuari",
        entityId: targetId,
        adfId: updates.adf_id ?? target.adf_id,
        summary: `Usuari ${target.username}: ${changes.length > 0 ? changes.join(", ") : "sense canvis"}`,
      });

      const row = UsersRepository.findPublicById(targetId);
      return reply.send(row);
    },
  );

  // DELETE /api/users/:id: eliminar usuari (mai a un mateix: ho comprova el guard).
  typed.delete(
    "/api/users/:id",
    {
      preHandler: [...manage, requireTargetUserScope({ denySelf: true })],
      schema: {
        tags: ["users"],
        summary: "Elimina un usuari i neteja la seva identitat MQTT",
        params: paramsSchema,
      },
    },
    async (request, reply) => {
      const targetId = request.params.id;

      const target = UsersRepository.findById(targetId);
      if (!target) {
        throw new BadRequestError("Usuari no trobat");
      }

      // Els fills de l'usuari els resol la BD amb les accions ON DELETE de
      // l'esquema: `mqtt_users` i `access_tokens` cauen en cascada i
      // `incidencia_events.usuari_id` queda a NULL. Només cal llegir la identitat
      // MQTT abans d'esborrar per netejar-la també a DynSec.
      const mqttUsername = UsersRepository.deleteReturningMqttUsername(targetId);
      audit(request, {
        action: "usuari.delete",
        entity: "usuari",
        entityId: targetId,
        adfId: target.adf_id,
        summary: `Usuari ${target.username} esborrat`,
      });

      // Supressió de les traces del monitoratge (ADR 0019): qui ha entrat i quant
      // ha fet marxa amb l'usuari; els errors del sistema es queden sense amo.
      const purged = MonitoringRepository.purgeUser(targetId);
      request.log.info({ userId: targetId, ...purged }, "Traces del monitoratge esborrades");

      if (mqttUsername) {
        try {
          await deleteMqttUser(mqttUsername);
        } catch {
          /* MQTT pot no estar disponible; la neteja DB ja està feta */
        }
      }
      return reply.send({ success: true });
    },
  );

  // POST /api/users/:id/access-link: enllaç nou perquè l'usuari triï la seva contrasenya.
  typed.post(
    "/api/users/:id/access-link",
    {
      preHandler: [...manage, requireTargetUserScope()],
      schema: {
        tags: ["users"],
        summary: "Genera un enllaç d'accés nou (24 h) i invalida l'anterior",
        params: paramsSchema,
      },
    },
    async (request, reply) => {
      const targetId = request.params.id;

      const target = UsersRepository.findById(targetId);
      if (!target) {
        throw new BadRequestError("Usuari no trobat");
      }

      const link: AccessLink = {
        id: target.id,
        username: target.username,
        ...accessPayload(request, target.id, ACCESS_TTL_RESET_MS),
      };
      audit(request, {
        action: "usuari.access_link",
        entity: "usuari",
        entityId: targetId,
        adfId: target.adf_id,
        summary: `Enllaç d'accés generat per a ${target.username}`,
      });
      return reply.send(link);
    },
  );
}
