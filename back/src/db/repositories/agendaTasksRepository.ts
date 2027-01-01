import { and, asc, eq, inArray, sql } from "drizzle-orm";

import type {
  AgendaTask,
  AgendaTaskAssignee,
  AgendaTaskUpdate,
} from "@territoriadf/contracts/agenda";

import { db } from "../index.js";
import { agendaTaskAssignees, agendaTasks, users } from "../schema.js";

type TaskRow = typeof agendaTasks.$inferSelect;

/** Mapa de tasques → membres assignats, amb una sola consulta per lot. */
function assigneesByTask(taskIds: string[]): Map<string, AgendaTaskAssignee[]> {
  const map = new Map<string, AgendaTaskAssignee[]>();
  if (taskIds.length === 0) {
    return map;
  }
  const rows = db
    .select({
      task_id: agendaTaskAssignees.task_id,
      id: users.id,
      username: users.username,
    })
    .from(agendaTaskAssignees)
    .innerJoin(users, eq(agendaTaskAssignees.user_id, users.id))
    .where(inArray(agendaTaskAssignees.task_id, taskIds))
    .orderBy(asc(users.username))
    .all();
  for (const row of rows) {
    const list = map.get(row.task_id) ?? [];
    list.push({ id: row.id, username: row.username });
    map.set(row.task_id, list);
  }
  return map;
}

function toTask(row: TaskRow, assignats: AgendaTaskAssignee[]): AgendaTask {
  return {
    id: row.id,
    adf_id: row.adf_id,
    titol: row.titol,
    descripcio: row.descripcio,
    data: row.data,
    feta: row.feta,
    feta_at: row.feta_at,
    assignats,
    creat_per: row.creat_per,
    creat_at: row.creat_at,
    actualitzat_at: row.actualitzat_at,
  };
}

export const AgendaTasksRepository = {
  /** Tasques de l'ADF: primer les pendents, per data límit i sense data al final. */
  findByAdf(adfId: number): AgendaTask[] {
    const rows = db
      .select()
      .from(agendaTasks)
      .where(eq(agendaTasks.adf_id, adfId))
      .orderBy(
        asc(agendaTasks.feta),
        sql`${agendaTasks.data} IS NULL`,
        asc(agendaTasks.data),
        asc(agendaTasks.creat_at),
      )
      .all();
    const assignees = assigneesByTask(rows.map((row) => row.id));
    return rows.map((row) => toTask(row, assignees.get(row.id) ?? []));
  },

  /** Tasques de l'ADF sense marcar com a fetes. */
  countPending(adfId: number): number {
    const row = db
      .select({ count: sql<number>`count(*)` })
      .from(agendaTasks)
      .where(and(eq(agendaTasks.adf_id, adfId), eq(agendaTasks.feta, false)))
      .get();
    return row?.count ?? 0;
  },

  findById(id: string): AgendaTask | undefined {
    const row = db.select().from(agendaTasks).where(eq(agendaTasks.id, id)).get();
    if (!row) {
      return undefined;
    }
    return toTask(row, assigneesByTask([id]).get(id) ?? []);
  },

  insert(task: AgendaTask): void {
    db.insert(agendaTasks)
      .values({
        id: task.id,
        adf_id: task.adf_id,
        titol: task.titol,
        descripcio: task.descripcio,
        data: task.data,
        feta: task.feta,
        feta_at: task.feta_at,
        creat_per: task.creat_per,
        creat_at: task.creat_at,
        actualitzat_at: task.actualitzat_at,
      })
      .run();
  },

  update(id: string, changes: Partial<AgendaTaskUpdate>, actualitzatAt: string): void {
    db.update(agendaTasks)
      .set({ ...stripNonColumns(changes), actualitzat_at: actualitzatAt })
      .where(eq(agendaTasks.id, id))
      .run();
  },

  /** Substitueix la llista d'assignats de la tasca. */
  setAssignees(taskId: string, userIds: string[], actualitzatAt: string): void {
    db.transaction((tx) => {
      tx.delete(agendaTaskAssignees).where(eq(agendaTaskAssignees.task_id, taskId)).run();
      for (const userId of userIds) {
        tx.insert(agendaTaskAssignees).values({ task_id: taskId, user_id: userId }).run();
      }
      tx.update(agendaTasks)
        .set({ actualitzat_at: actualitzatAt })
        .where(eq(agendaTasks.id, taskId))
        .run();
    });
  },

  /** Afegeix un assignat; retorna `false` si ja hi era. */
  addAssignee(taskId: string, userId: string, actualitzatAt: string): boolean {
    return db.transaction((tx) => {
      const changes = tx
        .insert(agendaTaskAssignees)
        .values({ task_id: taskId, user_id: userId })
        .onConflictDoNothing()
        .run().changes;
      if (changes === 0) {
        return false;
      }
      tx.update(agendaTasks)
        .set({ actualitzat_at: actualitzatAt })
        .where(eq(agendaTasks.id, taskId))
        .run();
      return true;
    });
  },

  /** Treu un assignat; retorna `false` si no hi era. */
  removeAssignee(taskId: string, userId: string, actualitzatAt: string): boolean {
    return db.transaction((tx) => {
      const changes = tx
        .delete(agendaTaskAssignees)
        .where(
          and(eq(agendaTaskAssignees.task_id, taskId), eq(agendaTaskAssignees.user_id, userId)),
        )
        .run().changes;
      if (changes === 0) {
        return false;
      }
      tx.update(agendaTasks)
        .set({ actualitzat_at: actualitzatAt })
        .where(eq(agendaTasks.id, taskId))
        .run();
      return true;
    });
  },

  setDone(id: string, feta: boolean, actualitzatAt: string): AgendaTask | undefined {
    db.update(agendaTasks)
      .set({ feta, feta_at: feta ? actualitzatAt : null, actualitzat_at: actualitzatAt })
      .where(eq(agendaTasks.id, id))
      .run();
    return this.findById(id);
  },

  delete(id: string): number {
    return db.delete(agendaTasks).where(eq(agendaTasks.id, id)).run().changes;
  },
};

/** `assignats` viu a la taula d'assignacions i `adf_id` no es pot canviar. */
function stripNonColumns(changes: Partial<AgendaTaskUpdate>): Partial<AgendaTaskUpdate> {
  const copy = { ...changes };
  delete copy.adf_id;
  delete copy.assignats;
  return copy;
}
