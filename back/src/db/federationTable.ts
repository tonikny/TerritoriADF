import { sqliteTable, text, integer } from "drizzle-orm/sqlite-core";
import { sql } from "drizzle-orm";

import { FEDERATION_ROLES } from "@territoriadf/contracts/permissions";

import {
  federationAnnouncementAdfConstraints,
  federationAnnouncementAttachmentConstraints,
  federationAnnouncementConstraints,
  federationAnnouncementReadConstraints,
  federationMemberConstraints,
} from "./constraints.js";
import { adfs, users } from "./schema.js";

/**
 * Federacions d'ADFs. Una ADF pot estar en una federació o en cap
 * (`adfs.federation_id`, nul·lable). Les taules viuen fora de `schema.ts`, que
 * té un sostre de `max-lines`; el schema les torna a exportar.
 */
export const federations = sqliteTable("federations", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  nom: text("nom").notNull(),
  created_at: text("created_at")
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`),
});

/**
 * Rol de federació afegit a un usuari. La PK per `user_id` garanteix com a molt
 * una pertinença per persona; el rol propi continua vivint a `users.role`.
 */
export const federationMembers = sqliteTable(
  "federation_members",
  {
    user_id: text("user_id")
      .primaryKey()
      .references(() => users.id, { onDelete: "cascade" }),
    federation_id: integer("federation_id")
      .notNull()
      .references(() => federations.id, { onDelete: "cascade" }),
    role: text("role", { enum: [...FEDERATION_ROLES] })
      .notNull()
      .default("federacio"),
    created_at: text("created_at")
      .notNull()
      .default(sql`CURRENT_TIMESTAMP`),
  },
  (t) => federationMemberConstraints(t),
);

/**
 * Comunicats d'una federació. Amb `all_adfs` cert va adreçat a totes les ADFs
 * de la seva federació; si no, les destinatàries són a
 * `federation_announcement_adfs` (sempre una o més, de la mateixa federació).
 */
export const federationAnnouncements = sqliteTable(
  "federation_announcements",
  {
    id: text("id").primaryKey(), // UUID
    federation_id: integer("federation_id")
      .notNull()
      .references(() => federations.id, { onDelete: "cascade" }),
    all_adfs: integer("all_adfs", { mode: "boolean" }).notNull().default(false),
    titol: text("titol").notNull(),
    cos: text("cos").notNull(),
    // L'autor és historial: si l'usuari s'esborra, el comunicat queda.
    creat_per: text("creat_per").references(() => users.id, { onDelete: "set null" }),
    creat_at: text("creat_at")
      .notNull()
      .default(sql`CURRENT_TIMESTAMP`),
    actualitzat_at: text("actualitzat_at")
      .notNull()
      .default(sql`CURRENT_TIMESTAMP`),
  },
  (t) => federationAnnouncementConstraints(t),
);

/**
 * ADFs destinatàries d'un comunicat (una fila per ADF). Si l'ADF destinatària
 * s'esborra, la fila també; el comunicat el neteja el repositori de federacions.
 */
export const federationAnnouncementAdfs = sqliteTable(
  "federation_announcement_adfs",
  {
    announcement_id: text("announcement_id")
      .notNull()
      .references(() => federationAnnouncements.id, { onDelete: "cascade" }),
    adf_id: integer("adf_id")
      .notNull()
      .references(() => adfs.id, { onDelete: "cascade" }),
  },
  (t) => federationAnnouncementAdfConstraints(t),
);

/** Qui ha marcat cada comunicat com a llegit (una fila per persona i comunicat). */
export const federationAnnouncementReads = sqliteTable(
  "federation_announcement_reads",
  {
    announcement_id: text("announcement_id")
      .notNull()
      .references(() => federationAnnouncements.id, { onDelete: "cascade" }),
    user_id: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    read_at: text("read_at").notNull(),
  },
  (t) => federationAnnouncementReadConstraints(t),
);

/**
 * Adjunt d'un comunicat (com a molt un): PDF o imatge. Ací només hi ha les
 * metadades; el contingut viu en un fitxer `back/data/attachments/<announcementId>`
 * (ADR 0041), amb el camí derivat sempre de l'id del comunicat.
 */
export const federationAnnouncementAttachments = sqliteTable(
  "federation_announcement_attachments",
  {
    announcement_id: text("announcement_id")
      .primaryKey()
      .references(() => federationAnnouncements.id, { onDelete: "cascade" }),
    filename: text("filename").notNull(),
    mime_type: text("mime_type").notNull(),
    size: integer("size").notNull(),
    uploaded_at: text("uploaded_at")
      .notNull()
      .default(sql`CURRENT_TIMESTAMP`),
  },
  (t) => federationAnnouncementAttachmentConstraints(t),
);
