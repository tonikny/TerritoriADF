-- Tasques de l'agenda de les ADFs: llista de feines amb data límit opcional i
-- estat fet/pendent. Escrita a mà sobre el que va generar `drizzle-kit generate`:
-- s'hi ha afegit `STRICT` a la taula (totes les de l'aplicació ho són), s'han
-- tret els `PRAGMA foreign_keys` (els gestiona `runMigrations()`) i s'han posat
-- els `PRAGMA foreign_key_check` als extrems.
PRAGMA foreign_key_check;
--> statement-breakpoint
CREATE TABLE `agenda_tasks` (
	`id` text PRIMARY KEY NOT NULL,
	`adf_id` integer NOT NULL,
	`titol` text NOT NULL,
	`descripcio` text,
	`data` text,
	`feta` integer DEFAULT false NOT NULL,
	`creat_per` text,
	`creat_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	`actualitzat_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	FOREIGN KEY (`adf_id`) REFERENCES `adfs`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`creat_per`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "agenda_tasks_feta_check" CHECK("agenda_tasks"."feta" IN (0, 1)),
	CONSTRAINT "agenda_tasks_data_check" CHECK("agenda_tasks"."data" IS NULL OR "agenda_tasks"."data" GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]')
) STRICT;
--> statement-breakpoint
CREATE INDEX `idx_agenda_tasks_adf` ON `agenda_tasks` (`adf_id`);
--> statement-breakpoint
PRAGMA foreign_key_check;
