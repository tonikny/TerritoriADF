import { randomUUID } from "node:crypto";
import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";
import {
  agendaEventCreateSchema,
  agendaEventUpdateSchema,
  agendaQuerySchema,
  type AgendaEvent,
  type AgendaEventUpdate,
} from "@territoriadf/contracts/agenda";

import { AgendaRepository } from "../db/repositories/agendaRepository.js";
import { BadRequestError, ForbiddenError, NotFoundError } from "../errors.js";
import {
  ADF_FROM_QUERY,
  ADF_FROM_QUERY_OR_BODY,
  requireAdfScope,
  requireAuth,
  requireFederationAdfScope,
  requirePermission,
} from "../plugins/authorize.js";
import { audit } from "../services/audit.js";
import { defaultDeps, type ServiceDeps } from "../services/deps.js";

const idParamsSchema = z.object({ id: z.string().min(1) });

type Requester = { id: string; role: string; adf_id: number | null };

const AUDITED_FIELDS = [
  "titol",
  "descripcio",
  "tipus",
  "inici",
  "fi",
  "tot_el_dia",
  "lloc",
  "visibilitat",
  "recordatori_minuts",
] as const;

function assertRange(inici: string, fi: string): void {
  if (Date.parse(fi) < Date.parse(inici)) {
    throw new BadRequestError(
      "La data de fi ha de ser igual o posterior a la d'inici",
      "BAD_REQUEST",
    );
  }
}

/** Només l'ADF creadora o l'admin poden editar o esborrar un esdeveniment. */
function assertManageable(event: AgendaEvent, requester: Requester): void {
  if (requester.role === "admin") {
    return;
  }
  if (requester.adf_id !== null && event.adf_id === requester.adf_id) {
    return;
  }
  if (event.visibilitat === "TOTES_ADFS") {
    throw new ForbiddenError(
      "Només l'ADF creadora o l'admin poden modificar aquest esdeveniment",
      "AGENDA_FORBIDDEN",
    );
  }
  // Privat d'una altra ADF: no se'n revela l'existència.
  throw new NotFoundError("Esdeveniment no trobat", "AGENDA_NOT_FOUND");
}

function textOrNull(value: unknown): string | null {
  return value === null || value === undefined ? null : String(value);
}

function changesBetween(
  before: AgendaEvent | null,
  after: AgendaEvent,
): Array<{
  field: string;
  from: string | null;
  to: string | null;
}> {
  const changes: Array<{ field: string; from: string | null; to: string | null }> = [];
  for (const field of AUDITED_FIELDS) {
    const from = before ? textOrNull(before[field]) : null;
    const to = textOrNull(after[field]);
    if (from !== to) {
      changes.push({ field, from, to });
    }
  }
  return changes;
}

function findOrThrow(id: string): AgendaEvent {
  const event = AgendaRepository.findById(id);
  if (!event) {
    throw new NotFoundError("Esdeveniment no trobat", "AGENDA_NOT_FOUND");
  }
  return event;
}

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
        from: request.query.des_de,
        to: request.query.fins_a,
        tipus: request.query.tipus,
        // El rol de federació llegeix una altra ADF de la seva federació, però
        // només els esdeveniments compartits (`TOTES_ADFS`), mai els privats.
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
        requirePermission("manage_agenda"),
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
      const timestamp = deps.clock.nowIso();
      const event: AgendaEvent = {
        id: randomUUID(),
        adf_id: adfId,
        titol: request.body.titol,
        descripcio: request.body.descripcio ?? null,
        tipus: request.body.tipus,
        inici: request.body.inici,
        fi: request.body.fi,
        tot_el_dia: request.body.tot_el_dia ?? false,
        lloc: request.body.lloc ?? null,
        visibilitat: request.body.visibilitat ?? "ADF_PRIVADA",
        recordatori_minuts: request.body.recordatori_minuts ?? null,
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
        requirePermission("manage_agenda"),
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
      const existing = findOrThrow(request.params.id);
      assertManageable(existing, user);
      const body: Partial<AgendaEventUpdate> = request.body;
      const nextInici = body.inici ?? existing.inici;
      const nextFi = body.fi ?? existing.fi;
      assertRange(nextInici, nextFi);
      // Un canvi d'inici o de recordatori l'ha de tornar a enviar.
      const resetReminder =
        (body.inici !== undefined && body.inici !== existing.inici) ||
        (body.recordatori_minuts !== undefined &&
          body.recordatori_minuts !== existing.recordatori_minuts);
      const updated = AgendaRepository.update(existing.id, body, deps.clock.nowIso(), {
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
        requirePermission("manage_agenda"),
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
      const existing = findOrThrow(request.params.id);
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
}
