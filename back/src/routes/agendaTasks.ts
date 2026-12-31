import { randomUUID } from "node:crypto";
import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import {
  agendaTaskCreateSchema,
  agendaTaskDoneSchema,
  agendaTaskSelfAssigneeSchema,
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
import {
  assertTaskAdf,
  findTaskOrThrow,
  normalizeAssignees,
  taskAdfQuerySchema,
  taskChanges,
  taskIdParamsSchema,
} from "./agendaTaskShared.js";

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
        querystring: taskAdfQuerySchema,
        body: agendaTaskCreateSchema,
      },
    },
    async (request, reply) => {
      const user = request.authUser!;
      const adfId = request.query.adf ?? request.body.adf_id ?? user.adf_id;
      if (!adfId) {
        throw new BadRequestError("No s'ha pogut identificar l'ADF", "ADF_NOT_IDENTIFIED");
      }
      const assignats = normalizeAssignees(request.body.assignats, adfId) ?? [];
      const timestamp = deps.clock.nowIso();
      const task: AgendaTask = {
        id: randomUUID(),
        adf_id: adfId,
        titol: request.body.titol,
        descripcio: request.body.descripcio ?? null,
        data: request.body.data ?? null,
        feta: false,
        feta_at: null,
        assignats: [],
        creat_per: user.id,
        creat_at: timestamp,
        actualitzat_at: timestamp,
      };
      AgendaTasksRepository.insert(task);
      if (assignats.length > 0) {
        AgendaTasksRepository.setAssignees(task.id, assignats, timestamp);
      }
      const created = AgendaTasksRepository.findById(task.id) ?? task;
      audit(request, {
        action: "agenda.task.create",
        entity: "agenda",
        entityId: created.id,
        adfId: created.adf_id,
        summary: `Tasca «${created.titol}» creada`,
        details: taskChanges(null, created),
      });
      return reply.code(201).send(created);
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
        params: taskIdParamsSchema,
        querystring: taskAdfQuerySchema,
        body: agendaTaskDoneSchema,
      },
    },
    async (request, reply) => {
      const user = request.authUser!;
      const existing = findTaskOrThrow(request.params.id);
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
    "/api/agenda/tasques/:id/assignat",
    {
      preHandler: [
        requireAuth,
        requirePermission("view_agenda"),
        requireAdfScope(ADF_FROM_QUERY_OR_BODY),
      ],
      schema: {
        tags: ["agenda"],
        summary: "Afegeix o treu la persona de la sessió com a assignada a la tasca",
        params: taskIdParamsSchema,
        querystring: taskAdfQuerySchema,
        body: agendaTaskSelfAssigneeSchema,
      },
    },
    async (request, reply) => {
      const user = request.authUser!;
      const existing = findTaskOrThrow(request.params.id);
      assertTaskAdf(existing, user);
      if (user.adf_id === null || user.adf_id !== existing.adf_id) {
        throw new BadRequestError(
          "Només els membres de l'ADF es poden assignar la tasca",
          "AGENDA_TASK_ASSIGNEE_INVALID",
        );
      }
      const timestamp = deps.clock.nowIso();
      if (request.body.assignat) {
        const changed = AgendaTasksRepository.addAssignee(existing.id, user.id, timestamp);
        if (changed) {
          audit(request, {
            action: "agenda.task.join",
            entity: "agenda",
            entityId: existing.id,
            adfId: existing.adf_id,
            summary: `S'ha afegit la persona de la sessió a la tasca «${existing.titol}»`,
          });
        }
      } else {
        const changed = AgendaTasksRepository.removeAssignee(existing.id, user.id, timestamp);
        if (changed) {
          audit(request, {
            action: "agenda.task.leave",
            entity: "agenda",
            entityId: existing.id,
            adfId: existing.adf_id,
            summary: `La persona de la sessió s'ha tret de la tasca «${existing.titol}»`,
          });
        }
      }
      return reply.send(AgendaTasksRepository.findById(existing.id) ?? existing);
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
        summary: "Edita una tasca de l'agenda (inclosa la llista d'assignats)",
        params: taskIdParamsSchema,
        querystring: taskAdfQuerySchema,
        body: agendaTaskUpdateSchema,
      },
    },
    async (request, reply) => {
      const user = request.authUser!;
      const existing = findTaskOrThrow(request.params.id);
      assertTaskAdf(existing, user);
      const body: Partial<AgendaTaskUpdate> = request.body;
      const nextAssignees = normalizeAssignees(body.assignats, existing.adf_id);
      const timestamp = deps.clock.nowIso();
      AgendaTasksRepository.update(existing.id, body, timestamp);
      if (nextAssignees !== undefined) {
        AgendaTasksRepository.setAssignees(existing.id, nextAssignees, timestamp);
      }
      const finalTask = AgendaTasksRepository.findById(existing.id) ?? existing;
      audit(request, {
        action: "agenda.task.update",
        entity: "agenda",
        entityId: finalTask.id,
        adfId: finalTask.adf_id,
        summary: `Tasca «${finalTask.titol}» actualitzada`,
        details: taskChanges(existing, finalTask),
      });
      return reply.send(finalTask);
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
        params: taskIdParamsSchema,
        querystring: taskAdfQuerySchema,
      },
    },
    async (request, reply) => {
      const user = request.authUser!;
      const existing = findTaskOrThrow(request.params.id);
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
