ALTER TABLE `monitoring_issues` ADD `reopened_at` text;--> statement-breakpoint
ALTER TABLE `monitoring_issues` ADD `reopen_count` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `monitoring_issues` ADD `dismissed_count` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
UPDATE `monitoring_issues` SET `dismissed_count` = `count` WHERE `status` = 'ignored';