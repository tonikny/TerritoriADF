-- Agenda de federació (ADR 0038): afegeix agenda_events.federation_id (FK
-- opcional a federations amb ON DELETE CASCADE) i la visibilitat FEDERACIO.
-- Escrita a mà sobre el que va generar `drizzle-kit generate`: s'ha afegit
-- `STRICT`, la còpia posa NULL a federation_id (la columna és nova), s'han
-- tret els `PRAGMA foreign_keys` (els gestiona `runMigrations()`) i s'han
-- posat els `PRAGMA foreign_key_check` als extrems.
PRAGMA foreign_key_check;
--> statement-breakpoint
CREATE TABLE `__new_agenda_events` (
	`id` text PRIMARY KEY NOT NULL,
	`adf_id` integer NOT NULL,
	`federation_id` integer,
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
	FOREIGN KEY (`federation_id`) REFERENCES `federations`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`creat_per`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "agenda_events_tipus_check" CHECK("tipus" IN ('guardia', 'formacio', 'assemblea', 'manteniment', 'altre')),
	CONSTRAINT "agenda_events_visibilitat_check" CHECK("visibilitat" IN ('ADF_PRIVADA', 'TOTES_ADFS', 'FEDERACIO')),
	CONSTRAINT "agenda_events_federacio_check" CHECK(("visibilitat" = 'FEDERACIO' AND "federation_id" IS NOT NULL) OR ("visibilitat" <> 'FEDERACIO' AND "federation_id" IS NULL)),
	CONSTRAINT "agenda_events_tot_el_dia_check" CHECK("tot_el_dia" IN (0, 1)),
	CONSTRAINT "agenda_events_rang_check" CHECK("fi" >= "inici"),
	CONSTRAINT "agenda_events_recordatori_check" CHECK("recordatori_minuts" IS NULL OR ("recordatori_minuts" >= 1 AND "recordatori_minuts" <= 10080))
) STRICT;
--> statement-breakpoint
INSERT INTO `__new_agenda_events`("id", "adf_id", "federation_id", "titol", "descripcio", "tipus", "inici", "fi", "tot_el_dia", "lloc", "visibilitat", "recordatori_minuts", "recordatori_enviat_at", "creat_per", "creat_at", "actualitzat_at") SELECT "id", "adf_id", NULL, "titol", "descripcio", "tipus", "inici", "fi", "tot_el_dia", "lloc", "visibilitat", "recordatori_minuts", "recordatori_enviat_at", "creat_per", "creat_at", "actualitzat_at" FROM `agenda_events`;
--> statement-breakpoint
DROP TABLE `agenda_events`;
--> statement-breakpoint
ALTER TABLE `__new_agenda_events` RENAME TO `agenda_events`;
--> statement-breakpoint
CREATE INDEX `idx_agenda_events_adf_inici` ON `agenda_events` (`adf_id`,`inici`);
--> statement-breakpoint
CREATE INDEX `idx_agenda_events_federation_inici` ON `agenda_events` (`federation_id`,`inici`);
--> statement-breakpoint
PRAGMA foreign_key_check;
