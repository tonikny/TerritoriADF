-- Comunicats de federació: lectures per usuari i adjunt opcional (PDF o
-- imatge). Escrita a mà sobre el que va generar `drizzle-kit generate`: s'hi ha
-- afegit `STRICT` a totes les taules (totes les de l'aplicació ho són) i s'han
-- posat els `PRAGMA foreign_key_check` als extrems.
PRAGMA foreign_key_check;
--> statement-breakpoint
CREATE TABLE `federation_announcement_attachments` (
	`announcement_id` text PRIMARY KEY NOT NULL,
	`filename` text NOT NULL,
	`mime_type` text NOT NULL,
	`size` integer NOT NULL,
	`data` blob NOT NULL,
	`uploaded_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	FOREIGN KEY (`announcement_id`) REFERENCES `federation_announcements`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "federation_announcement_attachments_mime_check" CHECK("federation_announcement_attachments"."mime_type" IN ('application/pdf', 'image/jpeg', 'image/png', 'image/webp')),
	CONSTRAINT "federation_announcement_attachments_size_check" CHECK("federation_announcement_attachments"."size" > 0)
) STRICT;
--> statement-breakpoint
CREATE TABLE `federation_announcement_reads` (
	`announcement_id` text NOT NULL,
	`user_id` text NOT NULL,
	`read_at` text NOT NULL,
	PRIMARY KEY(`announcement_id`, `user_id`),
	FOREIGN KEY (`announcement_id`) REFERENCES `federation_announcements`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
) STRICT;
--> statement-breakpoint
CREATE INDEX `idx_federation_announcement_reads_user` ON `federation_announcement_reads` (`user_id`);
--> statement-breakpoint
PRAGMA foreign_key_check;
