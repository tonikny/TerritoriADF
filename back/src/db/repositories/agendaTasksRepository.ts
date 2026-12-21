import { asc, eq, sql } from "drizzle-orm";

import type { AgendaTask, AgendaTaskUpdate } from "@territoriadf/contracts/agenda";

import { db } from "../index.js";
import { agendaTasks } from "../schema.js";

type AgendaTaskRow = typeof agendaTasks.$inferSelect;

function toTask(row: AgendaTaskRow): AgendaTask {
  return {
    id: row.id,
    adf_id: row.adf_id,
    titol: row.titol,
    descripcio: row.descripcio,
    data: row.data,
    feta: row.feta,
    creat_per: row.creat_per,
    creat_at: row.creat_at,
    actualitzat_at: row.actualitzat_at,
  };
}

export const AgendaTasksRepository = {
  /** Tasques de l'ADF: primer les pendents, per data límit i sense data al final. */
  findByAdf(adfId: number): AgendaTask[] {
    return db
      .select()
      .from(agendaTasks)
      .where(eq(agendaTasks.adf_id, adfId))
      .orderBy(
        asc(agendaTasks.feta),
        sql`${agendaTasks.data} IS NULL`,
        asc(agendaTasks.data),
        asc(agendaTasks.creat_at),
      )
      .all()
      .map(toTask);
  },

  findById(id: string): AgendaTask | undefined {
    const row = db.select().from(agendaTasks).where(eq(agendaTasks.id, id)).get();
    return row ? toTask(row) : undefined;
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
        creat_per: task.creat_per,
        creat_at: task.creat_at,
        actualitzat_at: task.actualitzat_at,
      })
      .run();
  },

  update(
    id: string,
    changes: Partial<AgendaTaskUpdate>,
    actualitzatAt: string,
  ): AgendaTask | undefined {
    db.update(agendaTasks)
      .set({ ...stripAdf(changes), actualitzat_at: actualitzatAt })
      .where(eq(agendaTasks.id, id))
      .run();
    return this.findById(id);
  },

  setDone(id: string, feta: boolean, actualitzatAt: string): AgendaTask | undefined {
    db.update(agendaTasks)
      .set({ feta, actualitzat_at: actualitzatAt })
      .where(eq(agendaTasks.id, id))
      .run();
    return this.findById(id);
  },

  delete(id: string): number {
    return db.delete(agendaTasks).where(eq(agendaTasks.id, id)).run().changes;
  },
};

function stripAdf(changes: Partial<AgendaTaskUpdate>): Partial<AgendaTaskUpdate> {
  const copy = { ...changes };
  delete copy.adf_id;
  return copy;
}
