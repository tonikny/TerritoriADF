-- Federacions d'ADFs (ADR 0037): federations, federation_members,
-- federation_announcements, adfs.federation_id nul·lable i les noves entitats
-- d'auditoria. Escrita a mà sobre el que va generar `drizzle-kit generate`:
-- s'hi ha afegit `STRICT` a totes les taules, s'ha reconstruït `adfs` perquè la
-- FK tingui `ON DELETE SET NULL`, s'han tret els `PRAGMA foreign_keys` (els
-- gestiona `runMigrations()`) i s'han posat els `PRAGMA foreign_key_check` als
-- extrems.
PRAGMA foreign_key_check;
--> statement-breakpoint
CREATE TABLE `federations` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`nom` text NOT NULL,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL
) STRICT;
--> statement-breakpoint
CREATE TABLE `federation_members` (
	`user_id` text PRIMARY KEY NOT NULL,
	`federation_id` integer NOT NULL,
	`role` text DEFAULT 'federacio' NOT NULL,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`federation_id`) REFERENCES `federations`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "federation_members_role_check" CHECK("federation_members"."role" IN ('federacio'))
) STRICT;
--> statement-breakpoint
CREATE INDEX `idx_federation_members_federation` ON `federation_members` (`federation_id`);
--> statement-breakpoint
CREATE TABLE `federation_announcements` (
	`id` text PRIMARY KEY NOT NULL,
	`federation_id` integer NOT NULL,
	`titol` text NOT NULL,
	`cos` text NOT NULL,
	`creat_per` text,
	`creat_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	`actualitzat_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	FOREIGN KEY (`federation_id`) REFERENCES `federations`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`creat_per`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "federation_announcements_titol_check" CHECK(length(trim("federation_announcements"."titol")) > 0),
	CONSTRAINT "federation_announcements_cos_check" CHECK(length(trim("federation_announcements"."cos")) > 0)
) STRICT;
--> statement-breakpoint
CREATE INDEX `idx_federation_announcements_federation_created` ON `federation_announcements` (`federation_id`,`creat_at`);
--> statement-breakpoint
CREATE TABLE `__new_adfs` (
	`id` integer PRIMARY KEY NOT NULL,
	`nom` text NOT NULL,
	`osm_relations` text NOT NULL,
	`bbox` text,
	`center` text,
	`boundary_geojson` text,
	`tracking_shared` integer DEFAULT false,
	`federation_id` integer,
	`created_at` text DEFAULT CURRENT_TIMESTAMP,
	FOREIGN KEY (`federation_id`) REFERENCES `federations`(`id`) ON UPDATE no action ON DELETE set null
) STRICT;
--> statement-breakpoint
INSERT INTO `__new_adfs`("id", "nom", "osm_relations", "bbox", "center", "boundary_geojson", "tracking_shared", "federation_id", "created_at") SELECT "id", "nom", "osm_relations", "bbox", "center", "boundary_geojson", "tracking_shared", NULL, "created_at" FROM `adfs`;
--> statement-breakpoint
DROP TABLE `adfs`;
--> statement-breakpoint
ALTER TABLE `__new_adfs` RENAME TO `adfs`;
--> statement-breakpoint
CREATE INDEX `idx_adfs_federation` ON `adfs` (`federation_id`);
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
	CONSTRAINT "audit_log_entity_check" CHECK("__new_audit_log"."entity" IN ('hidrant', 'incidencia', 'usuari', 'adf', 'telegram_bot', 'agenda', 'federacio', 'comunicat'))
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
