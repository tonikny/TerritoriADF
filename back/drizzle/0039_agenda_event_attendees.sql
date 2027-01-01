-- Agenda: persones assistents als esdeveniments. Escrita a mà sobre el que va
-- generar `drizzle-kit generate`: s'hi ha afegit `STRICT` a la taula (totes les
-- de l'aplicació ho són) i els `PRAGMA foreign_key_check` als extrems.
PRAGMA foreign_key_check;
--> statement-breakpoint
CREATE TABLE `agenda_event_attendees` (
	`event_id` text NOT NULL,
	`user_id` text NOT NULL,
	PRIMARY KEY(`event_id`, `user_id`),
	FOREIGN KEY (`event_id`) REFERENCES `agenda_events`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
) STRICT;
--> statement-breakpoint
CREATE INDEX `idx_agenda_event_attendees_user` ON `agenda_event_attendees` (`user_id`);
--> statement-breakpoint
PRAGMA foreign_key_check;
