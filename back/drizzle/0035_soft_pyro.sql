-- Comunicats amb diverses ADF destinatàries (totes de la federació): la columna
-- `adf_id` es converteix en la taula `federation_announcement_adfs`. Els
-- comunicats que eren per a tota la federació (`adf_id` nul) passen a tenir com
-- a destinatàries totes les ADFs de la seva federació en el moment de migrar.
-- Escrita a mà sobre el que va generar `drizzle-kit generate`: s'hi ha afegit
-- `STRICT`, la còpia de destinatàries abans de reconstruir la taula, l'esborrat
-- dels comunicats que es queden sense cap ADF i els `PRAGMA foreign_key_check`
-- als extrems (els `PRAGMA foreign_keys` els gestiona `runMigrations()`).
PRAGMA foreign_key_check;
--> statement-breakpoint
CREATE TABLE `federation_announcement_adfs` (
	`announcement_id` text NOT NULL,
	`adf_id` integer NOT NULL,
	PRIMARY KEY(`announcement_id`, `adf_id`),
	FOREIGN KEY (`announcement_id`) REFERENCES `federation_announcements`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`adf_id`) REFERENCES `adfs`(`id`) ON UPDATE no action ON DELETE cascade
) STRICT;
--> statement-breakpoint
CREATE INDEX `idx_federation_announcement_adfs_adf` ON `federation_announcement_adfs` (`adf_id`);
--> statement-breakpoint
INSERT INTO `federation_announcement_adfs` ("announcement_id", "adf_id") SELECT "id", "adf_id" FROM `federation_announcements` WHERE "adf_id" IS NOT NULL;
--> statement-breakpoint
INSERT INTO `federation_announcement_adfs` ("announcement_id", "adf_id") SELECT a."id", ad."id" FROM `federation_announcements` a JOIN `adfs` ad ON ad."federation_id" = a."federation_id" WHERE a."adf_id" IS NULL;
--> statement-breakpoint
CREATE TABLE `__new_federation_announcements` (
	`id` text PRIMARY KEY NOT NULL,
	`federation_id` integer NOT NULL,
	`titol` text NOT NULL,
	`cos` text NOT NULL,
	`creat_per` text,
	`creat_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	`actualitzat_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	FOREIGN KEY (`federation_id`) REFERENCES `federations`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`creat_per`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "federation_announcements_titol_check" CHECK(length(trim("__new_federation_announcements"."titol")) > 0),
	CONSTRAINT "federation_announcements_cos_check" CHECK(length(trim("__new_federation_announcements"."cos")) > 0)
) STRICT;
--> statement-breakpoint
INSERT INTO `__new_federation_announcements`("id", "federation_id", "titol", "cos", "creat_per", "creat_at", "actualitzat_at") SELECT "id", "federation_id", "titol", "cos", "creat_per", "creat_at", "actualitzat_at" FROM `federation_announcements`;
--> statement-breakpoint
DROP TABLE `federation_announcements`;
--> statement-breakpoint
ALTER TABLE `__new_federation_announcements` RENAME TO `federation_announcements`;
--> statement-breakpoint
CREATE INDEX `idx_federation_announcements_federation_created` ON `federation_announcements` (`federation_id`,`creat_at`);
--> statement-breakpoint
DELETE FROM `federation_announcements` WHERE NOT EXISTS (
	SELECT 1 FROM `federation_announcement_adfs` WHERE `federation_announcement_adfs`.`announcement_id` = `federation_announcements`.`id`
);
--> statement-breakpoint
PRAGMA foreign_key_check;
