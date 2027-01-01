import { randomUUID } from "node:crypto";
import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";
import {
  agendaEventAttendSchema,
  agendaEventCreateSchema,
  agendaEventUpdateSchema,
  agendaQuerySchema,
  type AgendaEvent,
  type AgendaEventUpdate,
} from "@territoriadf/contracts/agenda";

import { AdfsRepository } from "../db/repositories/adfsRepository.js";
import {
  AgendaRepository,
  type AgendaEventInternalUpdate,
} from "../db/repositories/agendaRepository.js";
import { BadRequestError, NotFoundError } from "../errors.js";
import {
  ADF_FROM_QUERY,
  ADF_FROM_QUERY_OR_BODY,
  requireAdfScope,
  requireAnyPermission,
  requireAuth,
  requireComputedPermission,
  requireFederationAdfScope,
  requirePermission,
} from "../plugins/authorize.js";
import {
  assertEventVisible,
  assertManageable,
  assertRange,
  assertVisibilityChange,
  changesBetween,
  findAgendaOrThrow,
} from "../services/agendaPolicy.js";
import { audit } from "../services/audit.js";
import { defaultDeps, type ServiceDeps } from "../services/deps.js";

const idParamsSchema = z.object({ id: z.string().min(1) });

export function registerAgendaRoutes(app: FastifyInstance, deps: ServiceDeps = defaultDeps): void {
  const typed = app.withTypeProvider<ZodTypeProvider>();

  typed.get(
    "/api/agenda",
    {
      preHandler: [
        requireAuth,
        requirePermission("view_agenda"),
        requireFederationAdfScope(ADF_FROM_QUERY, { required: true }),
      ],
      schema: {
        tags: ["agenda"],
        summary: "Agenda d'una ADF dins un rang de dates",
        querystring: agendaQuerySchema,
      },
    },
    async (request, reply) => {
      const adfId = request.query.adf;
      if (!adfId) {
        throw new BadRequestError("No s'ha pogut identificar l'ADF", "ADF_NOT_IDENTIFIED");
      }
      assertRange(request.query.des_de, request.query.fins_a);
      const user = request.authUser!;
      const events = AgendaRepository.findInRange({
        adfId,
        federationId: AdfsRepository.findFederationId(adfId),
        from: request.query.des_de,
        to: request.query.fins_a,
        tipus: request.query.tipus,
        // El rol de federació llegeix una altra ADF de la seva federació, però
        // només els esdeveniments compartits (`TOTES_ADFS` i `FEDERACIO`),
        // mai els privats.
        includePrivate: user.role === "admin" || user.adf_id === adfId,
      });
      return reply.send(events);
    },
  );

  typed.post(
    "/api/agenda",
    {
      preHandler: [
        requireAuth,
        requireComputedPermission((request) =>
          (request.body as { visibilitat?: unknown } | undefined)?.visibilitat === "FEDERACIO"
            ? "manage_federation_agenda"
            : "manage_agenda",
        ),
        requireAdfScope(ADF_FROM_QUERY_OR_BODY, { required: true }),
      ],
      schema: {
        tags: ["agenda"],
        summary: "Crea un esdeveniment de l'agenda",
        querystring: z.object({ adf: z.coerce.number().int().positive().optional() }),
        body: agendaEventCreateSchema,
      },
    },
    async (request, reply) => {
      const user = request.authUser!;
      const adfId = request.query.adf ?? request.body.adf_id ?? user.adf_id;
      if (!adfId) {
        throw new BadRequestError("No s'ha pogut identificar l'ADF", "ADF_NOT_IDENTIFIED");
      }
      assertRange(request.body.inici, request.body.fi);
      const visibilitat = request.body.visibilitat ?? "ADF_PRIVADA";
      let federationId: number | null = null;
      if (visibilitat === "FEDERACIO") {
        federationId = AdfsRepository.findFederationId(adfId);
        if (federationId === null) {
          throw new BadRequestError(
            "L'ADF no pertany a cap federació",
            "AGENDA_FEDERATION_REQUIRED",
          );
        }
      }
      const timestamp = deps.clock.nowIso();
      const event: AgendaEvent = {
        id: randomUUID(),
        adf_id: adfId,
        federation_id: federationId,
        titol: request.body.titol,
        descripcio: request.body.descripcio ?? null,
        tipus: request.body.tipus,
        inici: request.body.inici,
        fi: request.body.fi,
        tot_el_dia: request.body.tot_el_dia ?? false,
        lloc: request.body.lloc ?? null,
        visibilitat,
        recordatori_minuts: request.body.recordatori_minuts ?? null,
        assistents: [],
        creat_per: user.id,
        creat_at: timestamp,
        actualitzat_at: timestamp,
      };
      AgendaRepository.insert(event);
      audit(request, {
        action: "agenda.create",
        entity: "agenda",
        entityId: event.id,
        adfId: event.adf_id,
        summary: `Esdeveniment «${event.titol}» creat (${event.tipus})`,
        details: changesBetween(null, event),
      });
      return reply.code(201).send(event);
    },
  );

  typed.patch(
    "/api/agenda/:id",
    {
      preHandler: [
        requireAuth,
        requireComputedPermission((request) =>
          (request.body as { visibilitat?: unknown } | undefined)?.visibilitat === "FEDERACIO"
            ? "manage_federation_agenda"
            : null,
        ),
        requireAnyPermission(["manage_agenda", "manage_federation_agenda"]),
        requireAdfScope(ADF_FROM_QUERY_OR_BODY),
      ],
      schema: {
        tags: ["agenda"],
        summary: "Edita un esdeveniment de l'agenda",
        params: idParamsSchema,
        querystring: z.object({ adf: z.coerce.number().int().positive().optional() }),
        body: agendaEventUpdateSchema,
      },
    },
    async (request, reply) => {
      const user = request.authUser!;
      const existing = findAgendaOrThrow(request.params.id);
      assertManageable(existing, user);
      const body: Partial<AgendaEventUpdate> = request.body;
      assertVisibilityChange(existing, body.visibilitat ?? existing.visibilitat, user);
      const update: AgendaEventInternalUpdate = { ...body };
      if (body.visibilitat === "FEDERACIO" && existing.visibilitat !== "FEDERACIO") {
        const federationId = AdfsRepository.findFederationId(existing.adf_id);
        if (federationId === null) {
          throw new BadRequestError(
            "L'ADF de l'esdeveniment no pertany a cap federació",
            "AGENDA_FEDERATION_REQUIRED",
          );
        }
        update.federation_id = federationId;
      } else if (
        body.visibilitat !== undefined &&
        body.visibilitat !== "FEDERACIO" &&
        existing.visibilitat === "FEDERACIO"
      ) {
        update.federation_id = null;
      }
      const nextInici = body.inici ?? existing.inici;
      const nextFi = body.fi ?? existing.fi;
      assertRange(nextInici, nextFi);
      // Un canvi d'inici o de recordatori l'ha de tornar a enviar.
      const resetReminder =
        (body.inici !== undefined && body.inici !== existing.inici) ||
        (body.recordatori_minuts !== undefined &&
          body.recordatori_minuts !== existing.recordatori_minuts);
      const updated = AgendaRepository.update(existing.id, update, deps.clock.nowIso(), {
        resetReminder,
      });
      if (!updated) {
        throw new NotFoundError("Esdeveniment no trobat", "AGENDA_NOT_FOUND");
      }
      audit(request, {
        action: "agenda.update",
        entity: "agenda",
        entityId: updated.id,
        adfId: updated.adf_id,
        summary: `Esdeveniment «${updated.titol}» actualitzat`,
        details: changesBetween(existing, updated),
      });
      return reply.send(updated);
    },
  );

  typed.delete(
    "/api/agenda/:id",
    {
      preHandler: [
        requireAuth,
        requireAnyPermission(["manage_agenda", "manage_federation_agenda"]),
        requireAdfScope(ADF_FROM_QUERY_OR_BODY),
      ],
      schema: {
        tags: ["agenda"],
        summary: "Esborra un esdeveniment de l'agenda",
        params: idParamsSchema,
        querystring: z.object({ adf: z.coerce.number().int().positive().optional() }),
      },
    },
    async (request, reply) => {
      const user = request.authUser!;
      const existing = findAgendaOrThrow(request.params.id);
      assertManageable(existing, user);
      AgendaRepository.delete(existing.id);
      audit(request, {
        action: "agenda.delete",
        entity: "agenda",
        entityId: existing.id,
        adfId: existing.adf_id,
        summary: `Esdeveniment «${existing.titol}» esborrat`,
      });
      return reply.code(204).send();
    },
  );

  typed.patch(
    "/api/agenda/:id/assistencia",
    {
      preHandler: [requireAuth, requirePermission("view_agenda")],
      schema: {
        tags: ["agenda"],
        summary: "Afegeix o treu la persona de la sessió com a assistent a l'esdeveniment",
        params: idParamsSchema,
        body: agendaEventAttendSchema,
      },
    },
    async (request, reply) => {
      const user = request.authUser!;
      const event = findAgendaOrThrow(request.params.id);
      assertEventVisible(event, user);
      const timestamp = deps.clock.nowIso();
      const changed = request.body.assistent
        ? AgendaRepository.addAttendee(event.id, user.id, timestamp)
        : AgendaRepository.removeAttendee(event.id, user.id, timestamp);
      if (changed) {
        audit(request, {
          action: request.body.assistent ? "agenda.join" : "agenda.leave",
          entity: "agenda",
          entityId: event.id,
          adfId: event.adf_id,
          summary: request.body.assistent
            ? `S'ha afegit la persona de la sessió a l'esdeveniment «${event.titol}»`
            : `La persona de la sessió s'ha tret de l'esdeveniment «${event.titol}»`,
        });
      }
      return reply.send(AgendaRepository.findById(event.id) ?? event);
    },
  );
}
