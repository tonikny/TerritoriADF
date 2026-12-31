import { sqliteTable, text, integer } from "drizzle-orm/sqlite-core";
import { sql } from "drizzle-orm";

import { AGENDA_TIPUS, AGENDA_VISIBILITATS } from "@territoriadf/contracts/agenda";

import {
  agendaEventAttendeeConstraints,
  agendaEventConstraints,
  agendaTaskAssigneeConstraints,
  agendaTaskConstraints,
} from "./constraints.js";
import { adfs, federations, users } from "./schema.js";

/**
 * Agenda de les ADFs: activitats planificades (guàrdies, formacions,
 * assemblees, manteniment…). Els instants es guarden en UTC (ISO 8601 amb `Z`)
 * i la UI els mostra en hora local.
 *
 * Viu fora de `schema.ts`, que té un sostre de `max-lines`; el schema el torna
 * a exportar i `drizzle-kit` el veu igual.
 */
export const agendaEvents = sqliteTable(
  "agenda_events",
  {
    id: text("id").primaryKey(), // UUID
    // L'agenda és planificació interna: si l'ADF desapareix, també.
    adf_id: integer("adf_id")
      .notNull()
      .references(() => adfs.id, { onDelete: "cascade" }),
    // Només per als esdeveniments `FEDERACIO`: la federació destinatària.
    // Si la federació s'esborra, l'esdeveniment també.
    federation_id: integer("federation_id").references(() => federations.id, {
      onDelete: "cascade",
    }),
    titol: text("titol").notNull(),
    descripcio: text("descripcio"),
    tipus: text("tipus", { enum: [...AGENDA_TIPUS] }).notNull(),
    inici: text("inici").notNull(), // ISO UTC
    fi: text("fi").notNull(), // ISO UTC, sempre >= inici
    tot_el_dia: integer("tot_el_dia", { mode: "boolean" }).notNull().default(false),
    lloc: text("lloc"),
    visibilitat: text("visibilitat", { enum: [...AGENDA_VISIBILITATS] })
      .notNull()
      .default("ADF_PRIVADA"),
    // El CHECK d'aquesta columna és a `constraints.ts`.
    // Recordatori per Telegram: minuts abans de l'inici i quan es va enviar.
    recordatori_minuts: integer("recordatori_minuts"),
    recordatori_enviat_at: text("recordatori_enviat_at"),
    // L'autor és historial: si l'usuari s'esborra, l'esdeveniment queda.
    creat_per: text("creat_per").references(() => users.id, { onDelete: "set null" }),
    creat_at: text("creat_at")
      .notNull()
      .default(sql`CURRENT_TIMESTAMP`),
    actualitzat_at: text("actualitzat_at")
      .notNull()
      .default(sql`CURRENT_TIMESTAMP`),
  },
  (t) => agendaEventConstraints(t),
);

/** Persones assistents a un esdeveniment: qualsevol persona que el pugui veure s'hi pot afegir o treure. */
export const agendaEventAttendees = sqliteTable(
  "agenda_event_attendees",
  {
    event_id: text("event_id")
      .notNull()
      .references(() => agendaEvents.id, { onDelete: "cascade" }),
    user_id: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
  },
  (t) => agendaEventAttendeeConstraints(t),
);

/**
 * Tasques de l'agenda d'una ADF: una llista de feines amb data límit opcional
 * i estat fet/pendent. Són privades de l'ADF (no es comparteixen entre ADFs).
 */
export const agendaTasks = sqliteTable(
  "agenda_tasks",
  {
    id: text("id").primaryKey(), // UUID
    adf_id: integer("adf_id")
      .notNull()
      .references(() => adfs.id, { onDelete: "cascade" }),
    titol: text("titol").notNull(),
    descripcio: text("descripcio"),
    data: text("data"), // YYYY-MM-DD local; NULL si no té data límit
    feta: integer("feta", { mode: "boolean" }).notNull().default(false),
    // Instant ISO UTC en què es va marcar feta; NULL si és pendent (o és antiga).
    feta_at: text("feta_at"),
    creat_per: text("creat_per").references(() => users.id, { onDelete: "set null" }),
    creat_at: text("creat_at")
      .notNull()
      .default(sql`CURRENT_TIMESTAMP`),
    actualitzat_at: text("actualitzat_at")
      .notNull()
      .default(sql`CURRENT_TIMESTAMP`),
  },
  (t) => agendaTaskConstraints(t),
);

/** Membres assignats a una tasca: qualsevol membre de la mateixa ADF s'hi pot afegir o treure. */
export const agendaTaskAssignees = sqliteTable(
  "agenda_task_assignees",
  {
    task_id: text("task_id")
      .notNull()
      .references(() => agendaTasks.id, { onDelete: "cascade" }),
    user_id: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
  },
  (t) => agendaTaskAssigneeConstraints(t),
);
