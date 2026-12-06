CREATE TABLE `access_events` (
	`at` text NOT NULL,
	`kind` text NOT NULL,
	`result` text NOT NULL,
	`user_id` text,
	`username` text,
	`ip` text,
	`user_agent` text,
	`request_id` text
);
--> statement-breakpoint
CREATE INDEX `idx_access_events_at` ON `access_events` (`at`);--> statement-breakpoint
CREATE INDEX `idx_access_events_user_at` ON `access_events` (`user_id`,`at`);--> statement-breakpoint
CREATE TABLE `monitoring_events` (
	`id` text PRIMARY KEY NOT NULL,
	`issue_id` integer NOT NULL,
	`at` text NOT NULL,
	`request_id` text,
	`user_id` text,
	`status_code` integer NOT NULL,
	`stack` text,
	`context` text DEFAULT '{}',
	FOREIGN KEY (`issue_id`) REFERENCES `monitoring_issues`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `idx_monitoring_events_issue_at` ON `monitoring_events` (`issue_id`,`at`);--> statement-breakpoint
CREATE INDEX `idx_monitoring_events_at` ON `monitoring_events` (`at`);--> statement-breakpoint
CREATE TABLE `monitoring_issues` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`fingerprint` text NOT NULL,
	`code` text NOT NULL,
	`method` text NOT NULL,
	`route` text NOT NULL,
	`message` text,
	`top_frame` text,
	`count` integer DEFAULT 0 NOT NULL,
	`first_seen` text NOT NULL,
	`last_seen` text NOT NULL,
	`status` text DEFAULT 'open' NOT NULL,
	`resolved_at` text,
	`resolved_by` text,
	`last_alert_at` text
);
--> statement-breakpoint
CREATE INDEX `idx_monitoring_issues_last_seen` ON `monitoring_issues` (`last_seen`);--> statement-breakpoint
CREATE UNIQUE INDEX `monitoring_issues_fingerprint_unique` ON `monitoring_issues` (`fingerprint`);--> statement-breakpoint
CREATE TABLE `monitoring_meta` (
	`key` text PRIMARY KEY NOT NULL,
	`value` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `request_stats` (
	`day` text NOT NULL,
	`method` text NOT NULL,
	`route` text NOT NULL,
	`count` integer DEFAULT 0 NOT NULL,
	`errors` integer DEFAULT 0 NOT NULL,
	`total_ms` integer DEFAULT 0 NOT NULL,
	`max_ms` integer DEFAULT 0 NOT NULL,
	`slow_count` integer DEFAULT 0 NOT NULL,
	`ms_le_50` integer DEFAULT 0 NOT NULL,
	`ms_le_100` integer DEFAULT 0 NOT NULL,
	`ms_le_300` integer DEFAULT 0 NOT NULL,
	`ms_le_1000` integer DEFAULT 0 NOT NULL,
	PRIMARY KEY(`day`, `method`, `route`)
);
--> statement-breakpoint
CREATE INDEX `idx_request_stats_day` ON `request_stats` (`day`);--> statement-breakpoint
CREATE TABLE `user_activity_daily` (
	`day` text NOT NULL,
	`user_id` text NOT NULL,
	`requests` integer DEFAULT 0 NOT NULL,
	`last_at` text,
	PRIMARY KEY(`day`, `user_id`)
);
