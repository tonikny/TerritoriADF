import { and, asc, eq, gt, gte, isNotNull, isNull, lte, or, sql, type SQL } from "drizzle-orm";

import type { AgendaEvent, AgendaEventUpdate, AgendaTipus } from "@territoriadf/contracts/agenda";

import { db } from "../index.js";
import { agendaEvents } from "../schema.js";

export interface AgendaFindParams {
  adfId: number;
  /** Federació de l'ADF consultada; `null` si no en té. */
  federationId?: number | null | undefined;
  from: string;
  to: string;
  tipus?: AgendaTipus | undefined;
  /**
   * `false` per a lectors de federació d'una altra ADF: només els
   * esdeveniments compartits (`TOTES_ADFS` i `FEDERACIO` de la federació).
   */
  includePrivate?: boolean | undefined;
}

/** Canvis interns de l'agenda: `federation_id` només el resol la ruta. */
export type AgendaEventInternalUpdate = Partial<AgendaEventUpdate> & {
  federation_id?: number | null | undefined;
};

type AgendaRow = typeof agendaEvents.$inferSelect;

/** Forma pública del contracte: `recordatori_enviat_at` és intern del servidor. */
function toEvent(row: AgendaRow): AgendaEvent {
  return {
    id: row.id,
    adf_id: row.adf_id,
    federation_id: row.federation_id ?? null,
    titol: row.titol,
    descripcio: row.descripcio,
    tipus: row.tipus,
    inici: row.inici,
    fi: row.fi,
    tot_el_dia: row.tot_el_dia,
    lloc: row.lloc,
    visibilitat: row.visibilitat,
    recordatori_minuts: row.recordatori_minuts ?? null,
    creat_per: row.creat_per,
    creat_at: row.creat_at,
    actualitzat_at: row.actualitzat_at,
  };
}

export const AgendaRepository = {
  /**
   * Esdeveniments de l'ADF demanada dins del rang [from, to] (dos rangs es
   * superposen si `inici <= to` i `fi >= from`), més els `TOTES_ADFS` d'altres
   * ADFs i els `FEDERACIO` de la mateixa federació. L'ordre és cronològic per
   * hora d'inici.
   */
  findInRange(params: AgendaFindParams): AgendaEvent[] {
    return db
      .select()
      .from(agendaEvents)
      .where(and(...rangeConditions(params)))
      .orderBy(asc(agendaEvents.inici))
      .all()
      .map(toEvent);
  },

  /** Nombre d'esdeveniments del rang amb la mateixa visibilitat que `findInRange`. */
  countInRange(params: Omit<AgendaFindParams, "tipus">): number {
    const row = db
      .select({ count: sql<number>`count(*)` })
      .from(agendaEvents)
      .where(and(...rangeConditions(params)))
      .get();
    return row?.count ?? 0;
  },

  findById(id: string): AgendaEvent | undefined {
    const row = db.select().from(agendaEvents).where(eq(agendaEvents.id, id)).get();
    return row ? toEvent(row) : undefined;
  },

  insert(row: AgendaEvent): void {
    db.insert(agendaEvents)
      .values({
        id: row.id,
        adf_id: row.adf_id,
        federation_id: row.federation_id,
        titol: row.titol,
        descripcio: row.descripcio,
        tipus: row.tipus,
        inici: row.inici,
        fi: row.fi,
        tot_el_dia: row.tot_el_dia,
        lloc: row.lloc,
        visibilitat: row.visibilitat,
        recordatori_minuts: row.recordatori_minuts,
        recordatori_enviat_at: null,
        creat_per: row.creat_per,
        creat_at: row.creat_at,
        actualitzat_at: row.actualitzat_at,
      })
      .run();
  },

  update(
    id: string,
    changes: AgendaEventInternalUpdate,
    actualitzatAt: string,
    options: { resetReminder?: boolean } = {},
  ): AgendaEvent | undefined {
    db.update(agendaEvents)
      .set({
        ...stripAdf(changes),
        actualitzat_at: actualitzatAt,
        ...(options.resetReminder ? { recordatori_enviat_at: null } : {}),
      })
      .where(eq(agendaEvents.id, id))
      .run();
    return this.findById(id);
  },

  delete(id: string): number {
    return db.delete(agendaEvents).where(eq(agendaEvents.id, id)).run().changes;
  },

  /** Esdeveniments no acabats amb recordatori pendent, del més proper al més llunyà. */
  findPendingReminders(nowIso: string): AgendaEvent[] {
    return db
      .select()
      .from(agendaEvents)
      .where(
        and(
          isNotNull(agendaEvents.recordatori_minuts),
          isNull(agendaEvents.recordatori_enviat_at),
          gt(agendaEvents.fi, nowIso),
        ),
      )
      .orderBy(asc(agendaEvents.inici))
      .all()
      .map(toEvent);
  },

  /** Marca el recordatori com a enviat; `false` si un altre ja l'havia marcat. */
  markReminderSent(id: string, at: string): boolean {
    return (
      db
        .update(agendaEvents)
        .set({ recordatori_enviat_at: at })
        .where(and(eq(agendaEvents.id, id), isNull(agendaEvents.recordatori_enviat_at)))
        .run().changes > 0
    );
  },
};

/** Condicions de visibilitat i de rang que comparteixen `findInRange` i `countInRange`. */
function rangeConditions(params: AgendaFindParams): SQL[] {
  const sharedConditions: SQL[] = [eq(agendaEvents.visibilitat, "TOTES_ADFS")];
  if (params.federationId !== undefined && params.federationId !== null) {
    sharedConditions.push(
      and(
        eq(agendaEvents.visibilitat, "FEDERACIO"),
        eq(agendaEvents.federation_id, params.federationId),
      )!,
    );
  }
  const sharedCondition =
    sharedConditions.length === 1 ? sharedConditions[0]! : or(...sharedConditions)!;
  const adfCondition =
    params.includePrivate === false
      ? sharedCondition
      : or(eq(agendaEvents.adf_id, params.adfId), sharedCondition)!;
  const conditions: SQL[] = [
    lte(agendaEvents.inici, params.to),
    gte(agendaEvents.fi, params.from),
    adfCondition,
  ];
  if (params.tipus) {
    conditions.push(eq(agendaEvents.tipus, params.tipus));
  }
  return conditions;
}

function stripAdf(changes: AgendaEventInternalUpdate): AgendaEventInternalUpdate {
  const copy = { ...changes };
  delete copy.adf_id;
  return copy;
}
