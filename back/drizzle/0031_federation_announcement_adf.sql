-- Comunicats destinats a una ADF concreta (ADR 0037): `adf_id` nul·lable amb
-- FK ON DELETE CASCADE. SQLite no pot afegir una FK amb acció a una taula
-- existent, així que es reconstrueix (CREATE + còpia + DROP + RENAME). Escrita
-- a mà sobre el que va generar `drizzle-kit generate`: s'hi ha afegit `STRICT`,
-- s'ha posat `ON DELETE cascade` a la FK i els `PRAGMA foreign_key_check` als
-- extrems (els `PRAGMA foreign_keys` els gestiona `runMigrations()`).
PRAGMA foreign_key_check;
--> statement-breakpoint
CREATE TABLE `__new_federation_announcements` (
	`id` text PRIMARY KEY NOT NULL,
	`federation_id` integer NOT NULL,
	`adf_id` integer,
	`titol` text NOT NULL,
	`cos` text NOT NULL,
	`creat_per` text,
	`creat_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	`actualitzat_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	FOREIGN KEY (`federation_id`) REFERENCES `federations`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`adf_id`) REFERENCES `adfs`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`creat_per`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "federation_announcements_titol_check" CHECK(length(trim("__new_federation_announcements"."titol")) > 0),
	CONSTRAINT "federation_announcements_cos_check" CHECK(length(trim("__new_federation_announcements"."cos")) > 0)
) STRICT;
--> statement-breakpoint
INSERT INTO `__new_federation_announcements`("id", "federation_id", "adf_id", "titol", "cos", "creat_per", "creat_at", "actualitzat_at") SELECT "id", "federation_id", NULL, "titol", "cos", "creat_per", "creat_at", "actualitzat_at" FROM `federation_announcements`;
--> statement-breakpoint
DROP TABLE `federation_announcements`;
--> statement-breakpoint
ALTER TABLE `__new_federation_announcements` RENAME TO `federation_announcements`;
--> statement-breakpoint
CREATE INDEX `idx_federation_announcements_federation_created` ON `federation_announcements` (`federation_id`,`creat_at`);
--> statement-breakpoint
CREATE INDEX `idx_federation_announcements_adf` ON `federation_announcements` (`adf_id`);
--> statement-breakpoint
PRAGMA foreign_key_check;
