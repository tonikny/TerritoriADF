CREATE TABLE `audit_log` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`at` text NOT NULL,
	`actor_id` text NOT NULL,
	`effective_actor_id` text,
	`action` text NOT NULL,
	`entity` text NOT NULL,
	`entity_id` text,
	`adf_id` integer,
	`summary` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_audit_log_at` ON `audit_log` (`at`);--> statement-breakpoint
CREATE INDEX `idx_audit_log_entity_entity_id` ON `audit_log` (`entity`,`entity_id`);--> statement-breakpoint
CREATE INDEX `idx_audit_log_adf_at` ON `audit_log` (`adf_id`,`at`);