import { z } from "zod";
import type { AgendaTask } from "@territoriadf/contracts/agenda";

import { AgendaTasksRepository } from "../db/repositories/agendaTasksRepository.js";
import { UsersRepository } from "../db/repositories/usersRepository.js";
import { BadRequestError, NotFoundError } from "../errors.js";

/** Peces compartides de les rutes de tasques (validació d'assignats i auditoria). */
export const taskIdParamsSchema = z.object({ id: z.string().min(1) });
export const taskAdfQuerySchema = z.object({ adf: z.coerce.number().int().positive().optional() });

export type TaskRequester = { role: string; adf_id: number | null };

const AUDITED_FIELDS = ["titol", "descripcio", "data"] as const;

export function findTaskOrThrow(id: string): AgendaTask {
  const task = AgendaTasksRepository.findById(id);
  if (!task) {
    throw new NotFoundError("Tasca no trobada", "AGENDA_TASK_NOT_FOUND");
  }
  return task;
}

/** Tots els assignats han d'existir i ser de la mateixa ADF que la tasca. */
export function normalizeAssignees(ids: string[] | undefined, adfId: number): string[] | undefined {
  if (ids === undefined) {
    return undefined;
  }
  const unique = [...new Set(ids)];
  for (const id of unique) {
    const assignee = UsersRepository.findScopeById(id);
    if (!assignee || assignee.adf_id !== adfId) {
      throw new BadRequestError(
        "El membre assignat no és d'aquesta ADF",
        "AGENDA_TASK_ASSIGNEE_INVALID",
      );
    }
  }
  return unique;
}

/** Les tasques són d'una sola ADF: una aliena no es revela. */
export function assertTaskAdf(task: AgendaTask, requester: TaskRequester): void {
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

function assigneesLabel(task: AgendaTask | null): string | null {
  if (!task || task.assignats.length === 0) {
    return null;
  }
  return task.assignats.map((assignee) => assignee.username).join(", ");
}

export function taskChanges(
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
  const fromAssignees = assigneesLabel(before);
  const toAssignees = assigneesLabel(after);
  if (fromAssignees !== toAssignees) {
    changes.push({ field: "assignats", from: fromAssignees, to: toAssignees });
  }
  return changes;
}
