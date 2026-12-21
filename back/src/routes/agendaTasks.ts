import { randomUUID } from "node:crypto";
import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";
import {
  agendaTaskCreateSchema,
  agendaTaskDoneSchema,
  agendaTasksQuerySchema,
  agendaTaskUpdateSchema,
  type AgendaTask,
  type AgendaTaskUpdate,
} from "@territoriadf/contracts/agenda";

import { AgendaTasksRepository } from "../db/repositories/agendaTasksRepository.js";
import { BadRequestError, NotFoundError } from "../errors.js";
import {
  ADF_FROM_QUERY,
  ADF_FROM_QUERY_OR_BODY,
  requireAdfScope,
  requireAuth,
  requirePermission,
} from "../plugins/authorize.js";
import { audit } from "../services/audit.js";
import { defaultDeps, type ServiceDeps } from "../services/deps.js";

const idParamsSchema = z.object({ id: z.string().min(1) });
const adfQuerySchema = z.object({ adf: z.coerce.number().int().positive().optional() });

type Requester = { role: string; adf_id: number | null };

const AUDITED_FIELDS = ["titol", "descripcio", "data"] as const;

function findOrThrow(id: string): AgendaTask {
  const task = AgendaTasksRepository.findById(id);
  if (!task) {
    throw new NotFoundError("Tasca no trobada", "AGENDA_TASK_NOT_FOUND");
  }
  return task;
}

/** Les tasques són d'una sola ADF: una aliena no es revela. */
function assertTaskAdf(task: AgendaTask, requester: Requester): void {
  if (requester.role === "admin") {
    return;
  }
  if (requester.adf_id !== null && task.adf_id === requester.adf_id) {
    return;
  }
  throw new NotFoundError("Tasca no trobada", "AGENDA_TASK_NOT_FOUND");
}

function textOrNull(value: unknown): string | null {
  return value === null || value === undefined ? null : String(value);
}

function taskChanges(
  before: AgendaTask | null,
  after: AgendaTask,
): Array<{ field: string; from: string | null; to: string | null }> {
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

export function registerAgendaTaskRoutes(
  app: FastifyInstance,
  deps: ServiceDeps = defaultDeps,
): void {
  const typed = app.withTypeProvider<ZodTypeProvider>();

  typed.get(
    "/api/agenda/tasques",
    {
      preHandler: [
        requireAuth,
        requirePermission("view_agenda"),
        requireAdfScope(ADF_FROM_QUERY, { required: true }),
      ],
      schema: {
        tags: ["agenda"],
        summary: "Tasques d'una ADF",
        querystring: agendaTasksQuerySchema,
      },
    },
    async (request, reply) => {
      const adfId = request.query.adf;
      if (!adfId) {
        throw new BadRequestError("No s'ha pogut identificar l'ADF", "ADF_NOT_IDENTIFIED");
      }
      return reply.send(AgendaTasksRepository.findByAdf(adfId));
    },
  );

  typed.post(
    "/api/agenda/tasques",
    {
      preHandler: [
        requireAuth,
        requirePermission("manage_agenda"),
        requireAdfScope(ADF_FROM_QUERY_OR_BODY, { required: true }),
      ],
      schema: {
        tags: ["agenda"],
        summary: "Crea una tasca de l'agenda",
        querystring: adfQuerySchema,
        body: agendaTaskCreateSchema,
      },
    },
    async (request, reply) => {
      const user = request.authUser!;
      const adfId = request.query.adf ?? request.body.adf_id ?? user.adf_id;
      if (!adfId) {
        throw new BadRequestError("No s'ha pogut identificar l'ADF", "ADF_NOT_IDENTIFIED");
      }
      const timestamp = deps.clock.nowIso();
      const task: AgendaTask = {
        id: randomUUID(),
        adf_id: adfId,
        titol: request.body.titol,
        descripcio: request.body.descripcio ?? null,
        data: request.body.data ?? null,
        feta: false,
        creat_per: user.id,
        creat_at: timestamp,
        actualitzat_at: timestamp,
      };
      AgendaTasksRepository.insert(task);
      audit(request, {
        action: "agenda.task.create",
        entity: "agenda",
        entityId: task.id,
        adfId: task.adf_id,
        summary: `Tasca «${task.titol}» creada`,
        details: taskChanges(null, task),
      });
      return reply.code(201).send(task);
    },
  );

  typed.patch(
    "/api/agenda/tasques/:id/fet",
    {
      preHandler: [
        requireAuth,
        requirePermission("view_agenda"),
        requireAdfScope(ADF_FROM_QUERY_OR_BODY),
      ],
      schema: {
        tags: ["agenda"],
        summary: "Marca una tasca com a feta o pendent",
        params: idParamsSchema,
        querystring: adfQuerySchema,
        body: agendaTaskDoneSchema,
      },
    },
    async (request, reply) => {
      const user = request.authUser!;
      const existing = findOrThrow(request.params.id);
      assertTaskAdf(existing, user);
      const updated = AgendaTasksRepository.setDone(
        existing.id,
        request.body.feta,
        deps.clock.nowIso(),
      );
      if (!updated) {
        throw new NotFoundError("Tasca no trobada", "AGENDA_TASK_NOT_FOUND");
      }
      if (updated.feta !== existing.feta) {
        audit(request, {
          action: "agenda.task.toggle",
          entity: "agenda",
          entityId: updated.id,
          adfId: updated.adf_id,
          summary: `Tasca «${updated.titol}» ${updated.feta ? "marcada com a feta" : "tornada a pendent"}`,
        });
      }
      return reply.send(updated);
    },
  );

  typed.patch(
    "/api/agenda/tasques/:id",
    {
      preHandler: [
        requireAuth,
        requirePermission("manage_agenda"),
        requireAdfScope(ADF_FROM_QUERY_OR_BODY),
      ],
      schema: {
        tags: ["agenda"],
        summary: "Edita una tasca de l'agenda",
        params: idParamsSchema,
        querystring: adfQuerySchema,
        body: agendaTaskUpdateSchema,
      },
    },
    async (request, reply) => {
      const user = request.authUser!;
      const existing = findOrThrow(request.params.id);
      assertTaskAdf(existing, user);
      const body: Partial<AgendaTaskUpdate> = request.body;
      const updated = AgendaTasksRepository.update(existing.id, body, deps.clock.nowIso());
      if (!updated) {
        throw new NotFoundError("Tasca no trobada", "AGENDA_TASK_NOT_FOUND");
      }
      audit(request, {
        action: "agenda.task.update",
        entity: "agenda",
        entityId: updated.id,
        adfId: updated.adf_id,
        summary: `Tasca «${updated.titol}» actualitzada`,
        details: taskChanges(existing, updated),
      });
      return reply.send(updated);
    },
  );

  typed.delete(
    "/api/agenda/tasques/:id",
    {
      preHandler: [
        requireAuth,
        requirePermission("manage_agenda"),
        requireAdfScope(ADF_FROM_QUERY_OR_BODY),
      ],
      schema: {
        tags: ["agenda"],
        summary: "Esborra una tasca de l'agenda",
        params: idParamsSchema,
        querystring: adfQuerySchema,
      },
    },
    async (request, reply) => {
      const user = request.authUser!;
      const existing = findOrThrow(request.params.id);
      assertTaskAdf(existing, user);
      AgendaTasksRepository.delete(existing.id);
      audit(request, {
        action: "agenda.task.delete",
        entity: "agenda",
        entityId: existing.id,
        adfId: existing.adf_id,
        summary: `Tasca «${existing.titol}» esborrada`,
      });
      return reply.code(204).send();
    },
  );
}
