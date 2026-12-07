-- Totes les taules passen a STRICT (V4-10). SQLite no permet alterar una
-- taula a STRICT: cal reconstruir-la (CREATE + còpia + DROP + RENAME), com ja
-- fa el migrador amb les claus foranes. `runMigrations()` desactiva
-- `foreign_keys` mentre dura, i en acabar comprova que no hi hagi òrfens.
PRAGMA foreign_key_check;
--> statement-breakpoint
CREATE TABLE `_strict_access_events` (
	`at` text NOT NULL,
	`kind` text NOT NULL,
	`result` text NOT NULL,
	`user_id` text,
	`username` text,
	`ip` text,
	`user_agent` text,
	`request_id` text
) STRICT;
--> statement-breakpoint
INSERT INTO `_strict_access_events` (`at`, `kind`, `result`, `user_id`, `username`, `ip`, `user_agent`, `request_id`) SELECT `at`, `kind`, `result`, `user_id`, `username`, `ip`, `user_agent`, `request_id` FROM `access_events`;
--> statement-breakpoint
DROP TABLE `access_events`;
--> statement-breakpoint
ALTER TABLE `_strict_access_events` RENAME TO `access_events`;
--> statement-breakpoint
CREATE INDEX `idx_access_events_at` ON `access_events` (`at`);
--> statement-breakpoint
CREATE INDEX `idx_access_events_user_at` ON `access_events` (`user_id`,`at`);
--> statement-breakpoint
CREATE INDEX `idx_access_events_result_at` ON `access_events` (`result`,`at`);
--> statement-breakpoint
CREATE TABLE `_strict_access_tokens` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`code_hash` text NOT NULL,
	`expires_at` text NOT NULL,
	`used_at` text,
	`created_at` text DEFAULT CURRENT_TIMESTAMP,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
) STRICT;
--> statement-breakpoint
INSERT INTO `_strict_access_tokens` (`id`, `user_id`, `code_hash`, `expires_at`, `used_at`, `created_at`) SELECT `id`, `user_id`, `code_hash`, `expires_at`, `used_at`, `created_at` FROM `access_tokens`;
--> statement-breakpoint
DROP TABLE `access_tokens`;
--> statement-breakpoint
ALTER TABLE `_strict_access_tokens` RENAME TO `access_tokens`;
--> statement-breakpoint
CREATE INDEX `idx_access_tokens_user_id` ON `access_tokens` (`user_id`);
--> statement-breakpoint
CREATE UNIQUE INDEX `access_tokens_code_hash_unique` ON `access_tokens` (`code_hash`);
--> statement-breakpoint
CREATE TABLE `_strict_adfs` (
	`id` integer PRIMARY KEY NOT NULL,
	`nom` text NOT NULL,
	`osm_relations` text NOT NULL,
	`bbox` text,
	`center` text,
	`boundary_geojson` text,
	`created_at` text DEFAULT CURRENT_TIMESTAMP
, `tracking_shared` integer DEFAULT false) STRICT;
--> statement-breakpoint
INSERT INTO `_strict_adfs` (`id`, `nom`, `osm_relations`, `bbox`, `center`, `boundary_geojson`, `created_at`, `tracking_shared`) SELECT `id`, `nom`, `osm_relations`, `bbox`, `center`, `boundary_geojson`, `created_at`, `tracking_shared` FROM `adfs`;
--> statement-breakpoint
DROP TABLE `adfs`;
--> statement-breakpoint
ALTER TABLE `_strict_adfs` RENAME TO `adfs`;
--> statement-breakpoint
CREATE TABLE `_strict_audit_log` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`at` text NOT NULL,
	`actor_id` text NOT NULL,
	`effective_actor_id` text,
	`action` text NOT NULL,
	`entity` text NOT NULL,
	`entity_id` text,
	`adf_id` integer,
	`summary` text NOT NULL
) STRICT;
--> statement-breakpoint
INSERT INTO `_strict_audit_log` (`id`, `at`, `actor_id`, `effective_actor_id`, `action`, `entity`, `entity_id`, `adf_id`, `summary`) SELECT `id`, `at`, `actor_id`, `effective_actor_id`, `action`, `entity`, `entity_id`, `adf_id`, `summary` FROM `audit_log`;
--> statement-breakpoint
DROP TABLE `audit_log`;
--> statement-breakpoint
ALTER TABLE `_strict_audit_log` RENAME TO `audit_log`;
--> statement-breakpoint
CREATE INDEX `idx_audit_log_at` ON `audit_log` (`at`);
--> statement-breakpoint
CREATE INDEX `idx_audit_log_entity_entity_id` ON `audit_log` (`entity`,`entity_id`);
--> statement-breakpoint
CREATE INDEX `idx_audit_log_adf_at` ON `audit_log` (`adf_id`,`at`);
--> statement-breakpoint
CREATE TABLE `_strict_hidrants` (
	`id` text PRIMARY KEY NOT NULL,
	`osm_id` integer,
	`osm_version` integer,
	`adf_id` integer,
	`municipi` text,
	`lat` real NOT NULL,
	`lon` real NOT NULL,
	`osm_tags` text DEFAULT '{}',
	`private_tags` text DEFAULT '{}',
	`sync_status` text DEFAULT 'SYNCED' NOT NULL,
	`sync_error` text,
	`synced_at` text,
	`remote_lat` real,
	`remote_lon` real,
	`remote_osm_tags` text,
	`created_at` text DEFAULT CURRENT_TIMESTAMP,
	`updated_at` text DEFAULT CURRENT_TIMESTAMP, `service_tags` text DEFAULT '{}',
	FOREIGN KEY (`adf_id`) REFERENCES `adfs`(`id`) ON UPDATE no action ON DELETE set null
) STRICT;
--> statement-breakpoint
INSERT INTO `_strict_hidrants` (`id`, `osm_id`, `osm_version`, `adf_id`, `municipi`, `lat`, `lon`, `osm_tags`, `private_tags`, `sync_status`, `sync_error`, `synced_at`, `remote_lat`, `remote_lon`, `remote_osm_tags`, `created_at`, `updated_at`, `service_tags`) SELECT `id`, `osm_id`, `osm_version`, `adf_id`, `municipi`, `lat`, `lon`, `osm_tags`, `private_tags`, `sync_status`, `sync_error`, `synced_at`, `remote_lat`, `remote_lon`, `remote_osm_tags`, `created_at`, `updated_at`, `service_tags` FROM `hidrants`;
--> statement-breakpoint
DROP TABLE `hidrants`;
--> statement-breakpoint
ALTER TABLE `_strict_hidrants` RENAME TO `hidrants`;
--> statement-breakpoint
CREATE INDEX `idx_hidrants_adf` ON `hidrants` (`adf_id`);
--> statement-breakpoint
CREATE INDEX `idx_hidrants_osm_id` ON `hidrants` (`osm_id`);
--> statement-breakpoint
CREATE INDEX `idx_hidrants_sync_status` ON `hidrants` (`sync_status`);
--> statement-breakpoint
CREATE TABLE `_strict_incidencia_events` (
	`id` text PRIMARY KEY NOT NULL,
	`incidencia_id` text NOT NULL,
	`usuari_id` text,
	`tipus_event` text NOT NULL,
	`dades` text DEFAULT '{}',
	`creat_at` text DEFAULT CURRENT_TIMESTAMP,
	FOREIGN KEY (`incidencia_id`) REFERENCES `incidencies`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`usuari_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE set null
) STRICT;
--> statement-breakpoint
INSERT INTO `_strict_incidencia_events` (`id`, `incidencia_id`, `usuari_id`, `tipus_event`, `dades`, `creat_at`) SELECT `id`, `incidencia_id`, `usuari_id`, `tipus_event`, `dades`, `creat_at` FROM `incidencia_events`;
--> statement-breakpoint
DROP TABLE `incidencia_events`;
--> statement-breakpoint
ALTER TABLE `_strict_incidencia_events` RENAME TO `incidencia_events`;
--> statement-breakpoint
CREATE INDEX `idx_events_incidencia` ON `incidencia_events` (`incidencia_id`);
--> statement-breakpoint
CREATE TABLE `_strict_incidencies` (
	`id` text PRIMARY KEY NOT NULL,
	`titol` text NOT NULL,
	`tipus` text NOT NULL,
	`estat` text DEFAULT 'OBERT',
	`prioritat` text DEFAULT 'MITJANA',
	`adf_id` integer,
	`lat` real NOT NULL,
	`lon` real NOT NULL,
	`precisio` text DEFAULT 'DESCONEGUDA',
	`visibilitat` text DEFAULT 'ADF_PRIVADA',
	`creat_at` text DEFAULT CURRENT_TIMESTAMP,
	`actualitzat_at` text DEFAULT CURRENT_TIMESTAMP,
	FOREIGN KEY (`adf_id`) REFERENCES `adfs`(`id`) ON UPDATE no action ON DELETE set null
) STRICT;
--> statement-breakpoint
INSERT INTO `_strict_incidencies` (`id`, `titol`, `tipus`, `estat`, `prioritat`, `adf_id`, `lat`, `lon`, `precisio`, `visibilitat`, `creat_at`, `actualitzat_at`) SELECT `id`, `titol`, `tipus`, `estat`, `prioritat`, `adf_id`, `lat`, `lon`, `precisio`, `visibilitat`, `creat_at`, `actualitzat_at` FROM `incidencies`;
--> statement-breakpoint
DROP TABLE `incidencies`;
--> statement-breakpoint
ALTER TABLE `_strict_incidencies` RENAME TO `incidencies`;
--> statement-breakpoint
CREATE INDEX `idx_incidencies_adf` ON `incidencies` (`adf_id`);
--> statement-breakpoint
CREATE INDEX `idx_incidencies_estat` ON `incidencies` (`estat`);
--> statement-breakpoint
CREATE TABLE `_strict_monitoring_events` (
	`id` text PRIMARY KEY NOT NULL,
	`issue_id` integer NOT NULL,
	`at` text NOT NULL,
	`request_id` text,
	`user_id` text,
	`status_code` integer NOT NULL,
	`stack` text,
	`context` text DEFAULT '{}',
	FOREIGN KEY (`issue_id`) REFERENCES `monitoring_issues`(`id`) ON UPDATE no action ON DELETE cascade
) STRICT;
--> statement-breakpoint
INSERT INTO `_strict_monitoring_events` (`id`, `issue_id`, `at`, `request_id`, `user_id`, `status_code`, `stack`, `context`) SELECT `id`, `issue_id`, `at`, `request_id`, `user_id`, `status_code`, `stack`, `context` FROM `monitoring_events`;
--> statement-breakpoint
DROP TABLE `monitoring_events`;
--> statement-breakpoint
ALTER TABLE `_strict_monitoring_events` RENAME TO `monitoring_events`;
--> statement-breakpoint
CREATE INDEX `idx_monitoring_events_issue_at` ON `monitoring_events` (`issue_id`,`at`);
--> statement-breakpoint
CREATE INDEX `idx_monitoring_events_at` ON `monitoring_events` (`at`);
--> statement-breakpoint
CREATE TABLE `_strict_monitoring_issues` (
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
, `origin` text DEFAULT 'server' NOT NULL, `reopened_at` text, `reopen_count` integer DEFAULT 0 NOT NULL, `dismissed_count` integer DEFAULT 0 NOT NULL) STRICT;
--> statement-breakpoint
INSERT INTO `_strict_monitoring_issues` (`id`, `fingerprint`, `code`, `method`, `route`, `message`, `top_frame`, `count`, `first_seen`, `last_seen`, `status`, `resolved_at`, `resolved_by`, `last_alert_at`, `origin`, `reopened_at`, `reopen_count`, `dismissed_count`) SELECT `id`, `fingerprint`, `code`, `method`, `route`, `message`, `top_frame`, `count`, `first_seen`, `last_seen`, `status`, `resolved_at`, `resolved_by`, `last_alert_at`, `origin`, `reopened_at`, `reopen_count`, `dismissed_count` FROM `monitoring_issues`;
--> statement-breakpoint
DROP TABLE `monitoring_issues`;
--> statement-breakpoint
ALTER TABLE `_strict_monitoring_issues` RENAME TO `monitoring_issues`;
--> statement-breakpoint
CREATE INDEX `idx_monitoring_issues_last_seen` ON `monitoring_issues` (`last_seen`);
--> statement-breakpoint
CREATE UNIQUE INDEX `monitoring_issues_fingerprint_unique` ON `monitoring_issues` (`fingerprint`);
--> statement-breakpoint
CREATE INDEX `idx_monitoring_issues_status_last_seen` ON `monitoring_issues` (`status`,`last_seen`);
--> statement-breakpoint
CREATE TABLE `_strict_monitoring_meta` (
	`key` text PRIMARY KEY NOT NULL,
	`value` text NOT NULL
) STRICT;
--> statement-breakpoint
INSERT INTO `_strict_monitoring_meta` (`key`, `value`) SELECT `key`, `value` FROM `monitoring_meta`;
--> statement-breakpoint
DROP TABLE `monitoring_meta`;
--> statement-breakpoint
ALTER TABLE `_strict_monitoring_meta` RENAME TO `monitoring_meta`;
--> statement-breakpoint
CREATE TABLE `_strict_mqtt_users` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`mqtt_username` text NOT NULL,
	`mqtt_password_enc` text,
	`enabled` integer DEFAULT false,
	`created_at` text DEFAULT CURRENT_TIMESTAMP,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
) STRICT;
--> statement-breakpoint
INSERT INTO `_strict_mqtt_users` (`id`, `user_id`, `mqtt_username`, `mqtt_password_enc`, `enabled`, `created_at`) SELECT `id`, `user_id`, `mqtt_username`, `mqtt_password_enc`, `enabled`, `created_at` FROM `mqtt_users`;
--> statement-breakpoint
DROP TABLE `mqtt_users`;
--> statement-breakpoint
ALTER TABLE `_strict_mqtt_users` RENAME TO `mqtt_users`;
--> statement-breakpoint
CREATE INDEX `idx_mqtt_users_user_id` ON `mqtt_users` (`user_id`);
--> statement-breakpoint
CREATE UNIQUE INDEX `mqtt_users_mqtt_username_unique` ON `mqtt_users` (`mqtt_username`);
--> statement-breakpoint
CREATE TABLE `_strict_request_stats` (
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
) STRICT;
--> statement-breakpoint
INSERT INTO `_strict_request_stats` (`day`, `method`, `route`, `count`, `errors`, `total_ms`, `max_ms`, `slow_count`, `ms_le_50`, `ms_le_100`, `ms_le_300`, `ms_le_1000`) SELECT `day`, `method`, `route`, `count`, `errors`, `total_ms`, `max_ms`, `slow_count`, `ms_le_50`, `ms_le_100`, `ms_le_300`, `ms_le_1000` FROM `request_stats`;
--> statement-breakpoint
DROP TABLE `request_stats`;
--> statement-breakpoint
ALTER TABLE `_strict_request_stats` RENAME TO `request_stats`;
--> statement-breakpoint
CREATE INDEX `idx_request_stats_day` ON `request_stats` (`day`);
--> statement-breakpoint
CREATE TABLE `_strict_telegram_bots` (
	`id` text PRIMARY KEY NOT NULL,
	`adf_id` integer NOT NULL,
	`bot_id` integer NOT NULL,
	`bot_username` text NOT NULL,
	`bot_name` text,
	`token_enc` text NOT NULL,
	`webhook_secret` text NOT NULL,
	`chat_id` integer,
	`group_name` text,
	`estat` text DEFAULT 'NO_CONFIGURAT',
	`created_at` text DEFAULT CURRENT_TIMESTAMP,
	`updated_at` text DEFAULT CURRENT_TIMESTAMP,
	FOREIGN KEY (`adf_id`) REFERENCES `adfs`(`id`) ON UPDATE no action ON DELETE cascade
) STRICT;
--> statement-breakpoint
INSERT INTO `_strict_telegram_bots` (`id`, `adf_id`, `bot_id`, `bot_username`, `bot_name`, `token_enc`, `webhook_secret`, `chat_id`, `group_name`, `estat`, `created_at`, `updated_at`) SELECT `id`, `adf_id`, `bot_id`, `bot_username`, `bot_name`, `token_enc`, `webhook_secret`, `chat_id`, `group_name`, `estat`, `created_at`, `updated_at` FROM `telegram_bots`;
--> statement-breakpoint
DROP TABLE `telegram_bots`;
--> statement-breakpoint
ALTER TABLE `_strict_telegram_bots` RENAME TO `telegram_bots`;
--> statement-breakpoint
CREATE UNIQUE INDEX `telegram_bots_adf_id_unique` ON `telegram_bots` (`adf_id`);
--> statement-breakpoint
CREATE UNIQUE INDEX `telegram_bots_bot_id_unique` ON `telegram_bots` (`bot_id`);
--> statement-breakpoint
CREATE UNIQUE INDEX `telegram_bots_chat_id_unique` ON `telegram_bots` (`chat_id`);
--> statement-breakpoint
CREATE TABLE `_strict_telegram_links` (
	`id` text PRIMARY KEY NOT NULL,
	`telegram_bot_id` text NOT NULL,
	`code_hash` text NOT NULL,
	`expires_at` text NOT NULL,
	`used_at` text,
	`created_at` text DEFAULT CURRENT_TIMESTAMP,
	FOREIGN KEY (`telegram_bot_id`) REFERENCES `telegram_bots`(`id`) ON UPDATE no action ON DELETE cascade
) STRICT;
--> statement-breakpoint
INSERT INTO `_strict_telegram_links` (`id`, `telegram_bot_id`, `code_hash`, `expires_at`, `used_at`, `created_at`) SELECT `id`, `telegram_bot_id`, `code_hash`, `expires_at`, `used_at`, `created_at` FROM `telegram_links`;
--> statement-breakpoint
DROP TABLE `telegram_links`;
--> statement-breakpoint
ALTER TABLE `_strict_telegram_links` RENAME TO `telegram_links`;
--> statement-breakpoint
CREATE UNIQUE INDEX `telegram_links_code_hash_unique` ON `telegram_links` (`code_hash`);
--> statement-breakpoint
CREATE TABLE `_strict_user_activity_daily` (
	`day` text NOT NULL,
	`user_id` text NOT NULL,
	`requests` integer DEFAULT 0 NOT NULL,
	`last_at` text,
	PRIMARY KEY(`day`, `user_id`)
) STRICT;
--> statement-breakpoint
INSERT INTO `_strict_user_activity_daily` (`day`, `user_id`, `requests`, `last_at`) SELECT `day`, `user_id`, `requests`, `last_at` FROM `user_activity_daily`;
--> statement-breakpoint
DROP TABLE `user_activity_daily`;
--> statement-breakpoint
ALTER TABLE `_strict_user_activity_daily` RENAME TO `user_activity_daily`;
--> statement-breakpoint
CREATE TABLE `_strict_users` (
	`id` text PRIMARY KEY NOT NULL,
	`username` text NOT NULL,
	`password_hash` text NOT NULL,
	`token_version` integer DEFAULT 0 NOT NULL,
	`adf_id` integer,
	`role` text DEFAULT 'voluntari',
	`created_at` text DEFAULT CURRENT_TIMESTAMP,
	FOREIGN KEY (`adf_id`) REFERENCES `adfs`(`id`) ON UPDATE no action ON DELETE set null
) STRICT;
--> statement-breakpoint
INSERT INTO `_strict_users` (`id`, `username`, `password_hash`, `token_version`, `adf_id`, `role`, `created_at`) SELECT `id`, `username`, `password_hash`, `token_version`, `adf_id`, `role`, `created_at` FROM `users`;
--> statement-breakpoint
DROP TABLE `users`;
--> statement-breakpoint
ALTER TABLE `_strict_users` RENAME TO `users`;
--> statement-breakpoint
CREATE INDEX `idx_users_username` ON `users` (`username`);
--> statement-breakpoint
CREATE INDEX `idx_users_adf` ON `users` (`adf_id`);
--> statement-breakpoint
CREATE UNIQUE INDEX `users_username_unique` ON `users` (`username`);
--> statement-breakpoint
PRAGMA foreign_key_check;
