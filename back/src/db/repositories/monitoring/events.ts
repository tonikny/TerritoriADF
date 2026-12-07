import { desc, eq } from "drizzle-orm";

import type { MonitoringEvent } from "@territoriadf/contracts/monitoring";

import { db } from "../../index.js";
import { monitoringEvents } from "../../schema.js";
import { DEFAULT_LIMIT } from "./shared.js";

/** Ocurrències completes d'un error agrupat. */
export const eventsRepository = {
  /** Desa una ocurrència completa (amb `requestId`, pila i context). */
  addEvent(event: MonitoringEvent): void {
    db.insert(monitoringEvents)
      .values({
        id: event.id,
        issue_id: event.issue_id,
        at: event.at,
        request_id: event.request_id,
        user_id: event.user_id,
        status_code: event.status_code,
        stack: event.stack,
        context: event.context,
      })
      .run();
  },

  listIssueEvents(issueId: number, limit: number = DEFAULT_LIMIT): MonitoringEvent[] {
    return db
      .select()
      .from(monitoringEvents)
      .where(eq(monitoringEvents.issue_id, issueId))
      .orderBy(desc(monitoringEvents.at))
      .limit(limit)
      .all() as MonitoringEvent[];
  },
};
