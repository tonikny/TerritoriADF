-- Recordatoris de l'agenda (ADR 0034): `recordatori_minuts` i `recordatori_enviat_at`.
-- SQLite no pot afegir una clau `CHECK` a una taula existent, així que es
-- reconstrueix (CREATE + còpia + DROP + RENAME). Escrita a mà sobre el que va
-- generar `drizzle-kit generate`: s'hi ha afegit `STRICT`, s'han tret els
-- `PRAGMA foreign_keys` (els gestiona `runMigrations()`) i s'han posat els
-- `PRAGMA foreign_key_check` als extrems.
PRAGMA foreign_key_check;
--> statement-breakpoint
CREATE TABLE `__new_agenda_events` (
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
	`recordatori_minuts` integer,
	`recordatori_enviat_at` text,
	`creat_per` text,
	`creat_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	`actualitzat_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	FOREIGN KEY (`adf_id`) REFERENCES `adfs`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`creat_per`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "agenda_events_tipus_check" CHECK("__new_agenda_events"."tipus" IN ('guardia', 'formacio', 'assemblea', 'manteniment', 'altre')),
	CONSTRAINT "agenda_events_visibilitat_check" CHECK("__new_agenda_events"."visibilitat" IN ('ADF_PRIVADA', 'TOTES_ADFS')),
	CONSTRAINT "agenda_events_tot_el_dia_check" CHECK("__new_agenda_events"."tot_el_dia" IN (0, 1)),
	CONSTRAINT "agenda_events_rang_check" CHECK("__new_agenda_events"."fi" >= "__new_agenda_events"."inici"),
	CONSTRAINT "agenda_events_recordatori_check" CHECK("__new_agenda_events"."recordatori_minuts" IS NULL OR ("__new_agenda_events"."recordatori_minuts" >= 1 AND "__new_agenda_events"."recordatori_minuts" <= 10080))
) STRICT;
--> statement-breakpoint
INSERT INTO `__new_agenda_events`("id", "adf_id", "titol", "descripcio", "tipus", "inici", "fi", "tot_el_dia", "lloc", "visibilitat", "recordatori_minuts", "recordatori_enviat_at", "creat_per", "creat_at", "actualitzat_at") SELECT "id", "adf_id", "titol", "descripcio", "tipus", "inici", "fi", "tot_el_dia", "lloc", "visibilitat", NULL, NULL, "creat_per", "creat_at", "actualitzat_at" FROM `agenda_events`;--> statement-breakpoint
DROP TABLE `agenda_events`;--> statement-breakpoint
ALTER TABLE `__new_agenda_events` RENAME TO `agenda_events`;--> statement-breakpoint
CREATE INDEX `idx_agenda_events_adf_inici` ON `agenda_events` (`adf_id`,`inici`);--> statement-breakpoint
PRAGMA foreign_key_check;
