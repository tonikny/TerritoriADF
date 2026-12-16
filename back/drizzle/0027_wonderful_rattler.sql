-- Agenda de les ADFs (ADR 0033) i ampliació de l'entitat d'auditoria amb `agenda`.
-- Escrita a mà sobre el que va generar `drizzle-kit generate`: s'hi ha afegit
-- `STRICT` a les dues taules, s'han tret els `PRAGMA foreign_keys` (els gestiona
-- `runMigrations()`) i s'han posat els `PRAGMA foreign_key_check` als extrems.
PRAGMA foreign_key_check;
--> statement-breakpoint
CREATE TABLE `agenda_events` (
	`id` text PRIMARY KEY NOT NULL,
	`adf_id` integer NOT NULL,
	`titol` text NOT NULL,
	`descripcio` text,
	`tipus` text NOT NULL,
	`inici` text NOT NULL,
	`fi` text NOT NULL,
	`tot_el_dia` integer DEFAULT false NOT NULL,
	`lloc` text,
	`visibilitat` text DEFAULT 'ADF_PRIVADA' NOT NULL,
	`creat_per` text,
	`creat_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	`actualitzat_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	FOREIGN KEY (`adf_id`) REFERENCES `adfs`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`creat_per`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "agenda_events_tipus_check" CHECK("agenda_events"."tipus" IN ('guardia', 'formacio', 'assemblea', 'manteniment', 'altre')),
	CONSTRAINT "agenda_events_visibilitat_check" CHECK("agenda_events"."visibilitat" IN ('ADF_PRIVADA', 'TOTES_ADFS')),
	CONSTRAINT "agenda_events_tot_el_dia_check" CHECK("agenda_events"."tot_el_dia" IN (0, 1)),
	CONSTRAINT "agenda_events_rang_check" CHECK("agenda_events"."fi" >= "agenda_events"."inici")
) STRICT;
--> statement-breakpoint
CREATE INDEX `idx_agenda_events_adf_inici` ON `agenda_events` (`adf_id`,`inici`);--> statement-breakpoint
CREATE TABLE `__new_audit_log` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`at` text NOT NULL,
	`actor_id` text NOT NULL,
	`actor_name` text,
	`effective_actor_id` text,
	`action` text NOT NULL,
	`entity` text NOT NULL,
	`entity_id` text,
	`adf_id` integer,
	`summary` text NOT NULL,
	`details` text,
	CONSTRAINT "audit_log_entity_check" CHECK("__new_audit_log"."entity" IN ('hidrant', 'incidencia', 'usuari', 'adf', 'telegram_bot', 'agenda'))
) STRICT;
--> statement-breakpoint
INSERT INTO `__new_audit_log`("id", "at", "actor_id", "actor_name", "effective_actor_id", "action", "entity", "entity_id", "adf_id", "summary", "details") SELECT "id", "at", "actor_id", "actor_name", "effective_actor_id", "action", "entity", "entity_id", "adf_id", "summary", "details" FROM `audit_log`;--> statement-breakpoint
DROP TABLE `audit_log`;--> statement-breakpoint
ALTER TABLE `__new_audit_log` RENAME TO `audit_log`;--> statement-breakpoint
CREATE INDEX `idx_audit_log_at` ON `audit_log` (`at`);--> statement-breakpoint
CREATE INDEX `idx_audit_log_entity_entity_id` ON `audit_log` (`entity`,`entity_id`);--> statement-breakpoint
CREATE INDEX `idx_audit_log_adf_at` ON `audit_log` (`adf_id`,`at`);--> statement-breakpoint
PRAGMA foreign_key_check;
