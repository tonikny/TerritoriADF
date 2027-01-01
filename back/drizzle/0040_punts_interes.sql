-- Punts d'interès de les ADFs i nova entitat d'auditoria `punt_interes`.
-- Escrita a mà sobre el que va generar `drizzle-kit generate`: s'hi ha afegit
-- `STRICT` a totes les taules, s'han tret els `PRAGMA foreign_keys` (els
-- gestiona `runMigrations()`) i s'han posat els `PRAGMA foreign_key_check` als
-- extrems. La reconstrucció d'`audit_log` amplia la llista d'entitats del
-- `CHECK`.
PRAGMA foreign_key_check;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `punts_interes` (
	`id` text PRIMARY KEY NOT NULL,
	`adf_id` integer NOT NULL,
	`titol` text NOT NULL,
	`descripcio` text,
	`icona` text NOT NULL,
	`lat` real NOT NULL,
	`lon` real NOT NULL,
	`visibilitat` text DEFAULT 'ADF_PRIVADA' NOT NULL,
	`creat_per` text,
	`creat_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	`actualitzat_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	FOREIGN KEY (`adf_id`) REFERENCES `adfs`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`creat_per`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "punts_interes_titol_check" CHECK(length(trim("punts_interes"."titol")) > 0),
	CONSTRAINT "punts_interes_icona_check" CHECK("punts_interes"."icona" IN ('💧', '🤝', '📦', '🛠️', '🛤️', '⚠️', '🚧', '🏠', '📡', '🚒', '🅿️', '📌')),
	CONSTRAINT "punts_interes_visibilitat_check" CHECK("punts_interes"."visibilitat" IN ('ADF_PRIVADA', 'TOTES_ADFS')),
	CONSTRAINT "punts_interes_lat_check" CHECK("punts_interes"."lat" BETWEEN -90 AND 90),
	CONSTRAINT "punts_interes_lon_check" CHECK("punts_interes"."lon" BETWEEN -180 AND 180)
) STRICT;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `idx_punts_interes_adf` ON `punts_interes` (`adf_id`);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `idx_punts_interes_visibilitat` ON `punts_interes` (`visibilitat`);
--> statement-breakpoint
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
	CONSTRAINT "audit_log_entity_check" CHECK("__new_audit_log"."entity" IN ('hidrant', 'incidencia', 'usuari', 'adf', 'telegram_bot', 'agenda', 'federacio', 'comunicat', 'punt_interes'))
) STRICT;
--> statement-breakpoint
INSERT INTO `__new_audit_log`("id", "at", "actor_id", "actor_name", "effective_actor_id", "action", "entity", "entity_id", "adf_id", "summary", "details") SELECT "id", "at", "actor_id", "actor_name", "effective_actor_id", "action", "entity", "entity_id", "adf_id", "summary", "details" FROM `audit_log`;
--> statement-breakpoint
DROP TABLE `audit_log`;
--> statement-breakpoint
ALTER TABLE `__new_audit_log` RENAME TO `audit_log`;
--> statement-breakpoint
CREATE INDEX `idx_audit_log_at` ON `audit_log` (`at`);
--> statement-breakpoint
CREATE INDEX `idx_audit_log_entity_entity_id` ON `audit_log` (`entity`,`entity_id`);
--> statement-breakpoint
CREATE INDEX `idx_audit_log_adf_at` ON `audit_log` (`adf_id`,`at`);
--> statement-breakpoint
PRAGMA foreign_key_check;
