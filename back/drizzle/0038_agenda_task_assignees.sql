-- Tasques de l'agenda: diversos membres assignats i instant en què es va fer la
-- tasca. Escrita a mà sobre el que va generar `drizzle-kit generate`: s'hi ha
-- afegit `STRICT` a la taula (totes les de l'aplicació ho són) i els
-- `PRAGMA foreign_key_check` als extrems.
PRAGMA foreign_key_check;
--> statement-breakpoint
CREATE TABLE `agenda_task_assignees` (
	`task_id` text NOT NULL,
	`user_id` text NOT NULL,
	PRIMARY KEY(`task_id`, `user_id`),
	FOREIGN KEY (`task_id`) REFERENCES `agenda_tasks`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
) STRICT;
--> statement-breakpoint
CREATE INDEX `idx_agenda_task_assignees_user` ON `agenda_task_assignees` (`user_id`);
--> statement-breakpoint
ALTER TABLE `agenda_tasks` ADD `feta_at` text;
--> statement-breakpoint
PRAGMA foreign_key_check;
