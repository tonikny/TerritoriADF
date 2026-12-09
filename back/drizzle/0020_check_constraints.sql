-- Claus CHECK (V4-10). SQLite no permet afegir una restricció a una taula que
-- ja existeix: cal reconstruir-la (CREATE + còpia + DROP + RENAME), com fa la
-- `0019_strict_tables`. Cada taula nova torna a ser STRICT; `runMigrations()`
-- desactiva `foreign_keys` mentre dura la migració i en acabar comprova que no
-- hagi quedat cap fila òrfena.
--
-- Escrita a mà sobre el que va generar `drizzle-kit generate`: l'eina deixa els
-- `CREATE TABLE` sense `STRICT` i hi posa `PRAGMA foreign_keys=OFF/ON`, que dins
-- de la transacció del migrador no fa res. Cal corregir-ho a cada migració que
-- reconstrueixi taules (vegeu `docs/DEV.md`).
PRAGMA foreign_key_check;
--> statement-breakpoint
CREATE TABLE `__new_access_events` (
	`at` text NOT NULL,
	`kind` text NOT NULL,
	`result` text NOT NULL,
	`user_id` text,
	`username` text,
	`ip` text,
	`user_agent` text,
	`request_id` text,
	CONSTRAINT "access_events_kind_check" CHECK("__new_access_events"."kind" IN ('login', 'logout', 'password_change', 'access_link')),
	CONSTRAINT "access_events_result_check" CHECK("__new_access_events"."result" IN ('ok', 'fail', 'blocked'))
) STRICT;
--> statement-breakpoint
INSERT INTO `__new_access_events`("at", "kind", "result", "user_id", "username", "ip", "user_agent", "request_id") SELECT "at", "kind", "result", "user_id", "username", "ip", "user_agent", "request_id" FROM `access_events`;--> statement-breakpoint
DROP TABLE `access_events`;--> statement-breakpoint
ALTER TABLE `__new_access_events` RENAME TO `access_events`;--> statement-breakpoint
CREATE INDEX `idx_access_events_at` ON `access_events` (`at`);--> statement-breakpoint
CREATE INDEX `idx_access_events_user_at` ON `access_events` (`user_id`,`at`);--> statement-breakpoint
CREATE INDEX `idx_access_events_result_at` ON `access_events` (`result`,`at`);--> statement-breakpoint
CREATE TABLE `__new_audit_log` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`at` text NOT NULL,
	`actor_id` text NOT NULL,
	`effective_actor_id` text,
	`action` text NOT NULL,
	`entity` text NOT NULL,
	`entity_id` text,
	`adf_id` integer,
	`summary` text NOT NULL,
	CONSTRAINT "audit_log_entity_check" CHECK("__new_audit_log"."entity" IN ('hidrant', 'incidencia', 'usuari', 'adf', 'telegram_bot'))
) STRICT;
--> statement-breakpoint
INSERT INTO `__new_audit_log`("id", "at", "actor_id", "effective_actor_id", "action", "entity", "entity_id", "adf_id", "summary") SELECT "id", "at", "actor_id", "effective_actor_id", "action", "entity", "entity_id", "adf_id", "summary" FROM `audit_log`;--> statement-breakpoint
DROP TABLE `audit_log`;--> statement-breakpoint
ALTER TABLE `__new_audit_log` RENAME TO `audit_log`;--> statement-breakpoint
CREATE INDEX `idx_audit_log_at` ON `audit_log` (`at`);--> statement-breakpoint
CREATE INDEX `idx_audit_log_entity_entity_id` ON `audit_log` (`entity`,`entity_id`);--> statement-breakpoint
CREATE INDEX `idx_audit_log_adf_at` ON `audit_log` (`adf_id`,`at`);--> statement-breakpoint
CREATE TABLE `__new_hidrants` (
	`id` text PRIMARY KEY NOT NULL,
	`osm_id` integer,
	`osm_version` integer,
	`adf_id` integer,
	`municipi` text,
	`lat` real NOT NULL,
	`lon` real NOT NULL,
	`osm_tags` text DEFAULT '{}',
	`service_tags` text DEFAULT '{}',
	`private_tags` text DEFAULT '{}',
	`sync_status` text DEFAULT 'SYNCED' NOT NULL,
	`sync_error` text,
	`synced_at` text,
	`remote_lat` real,
	`remote_lon` real,
	`remote_osm_tags` text,
	`created_at` text DEFAULT CURRENT_TIMESTAMP,
	`updated_at` text DEFAULT CURRENT_TIMESTAMP,
	FOREIGN KEY (`adf_id`) REFERENCES `adfs`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "hidrants_sync_status_check" CHECK("__new_hidrants"."sync_status" IN ('SYNCED', 'MISSING_IN_OSM', 'PENDING_CREATE', 'PENDING_UPDATE', 'PENDING_DELETE', 'CONFLICT', 'ERROR', 'REVIEW')),
	CONSTRAINT "hidrants_lat_check" CHECK("__new_hidrants"."lat" BETWEEN -90 AND 90),
	CONSTRAINT "hidrants_lon_check" CHECK("__new_hidrants"."lon" BETWEEN -180 AND 180)
) STRICT;
--> statement-breakpoint
INSERT INTO `__new_hidrants`("id", "osm_id", "osm_version", "adf_id", "municipi", "lat", "lon", "osm_tags", "service_tags", "private_tags", "sync_status", "sync_error", "synced_at", "remote_lat", "remote_lon", "remote_osm_tags", "created_at", "updated_at") SELECT "id", "osm_id", "osm_version", "adf_id", "municipi", "lat", "lon", "osm_tags", "service_tags", "private_tags", "sync_status", "sync_error", "synced_at", "remote_lat", "remote_lon", "remote_osm_tags", "created_at", "updated_at" FROM `hidrants`;--> statement-breakpoint
DROP TABLE `hidrants`;--> statement-breakpoint
ALTER TABLE `__new_hidrants` RENAME TO `hidrants`;--> statement-breakpoint
CREATE INDEX `idx_hidrants_adf` ON `hidrants` (`adf_id`);--> statement-breakpoint
CREATE INDEX `idx_hidrants_osm_id` ON `hidrants` (`osm_id`);--> statement-breakpoint
CREATE INDEX `idx_hidrants_sync_status` ON `hidrants` (`sync_status`);--> statement-breakpoint
CREATE TABLE `__new_incidencies` (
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
	FOREIGN KEY (`adf_id`) REFERENCES `adfs`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "incidencies_estat_check" CHECK("__new_incidencies"."estat" IN ('OBERT', 'EN_PROGRES', 'RESOLT', 'TANCAT')),
	CONSTRAINT "incidencies_prioritat_check" CHECK("__new_incidencies"."prioritat" IN ('BAIXA', 'MITJANA', 'ALTA')),
	CONSTRAINT "incidencies_precisio_check" CHECK("__new_incidencies"."precisio" IN ('DESCONEGUDA', 'MUNICIPI', 'AREA', 'EXACTA')),
	CONSTRAINT "incidencies_visibilitat_check" CHECK("__new_incidencies"."visibilitat" IN ('PUBLICA', 'TOTES_ADFS', 'ADF_PRIVADA')),
	CONSTRAINT "incidencies_lat_check" CHECK("__new_incidencies"."lat" BETWEEN -90 AND 90),
	CONSTRAINT "incidencies_lon_check" CHECK("__new_incidencies"."lon" BETWEEN -180 AND 180)
) STRICT;
--> statement-breakpoint
INSERT INTO `__new_incidencies`("id", "titol", "tipus", "estat", "prioritat", "adf_id", "lat", "lon", "precisio", "visibilitat", "creat_at", "actualitzat_at") SELECT "id", "titol", "tipus", "estat", "prioritat", "adf_id", "lat", "lon", "precisio", "visibilitat", "creat_at", "actualitzat_at" FROM `incidencies`;--> statement-breakpoint
DROP TABLE `incidencies`;--> statement-breakpoint
ALTER TABLE `__new_incidencies` RENAME TO `incidencies`;--> statement-breakpoint
CREATE INDEX `idx_incidencies_adf` ON `incidencies` (`adf_id`);--> statement-breakpoint
CREATE INDEX `idx_incidencies_estat` ON `incidencies` (`estat`);--> statement-breakpoint
CREATE TABLE `__new_monitoring_events` (
	`id` text PRIMARY KEY NOT NULL,
	`issue_id` integer NOT NULL,
	`at` text NOT NULL,
	`request_id` text,
	`user_id` text,
	`status_code` integer NOT NULL,
	`stack` text,
	`context` text DEFAULT '{}',
	FOREIGN KEY (`issue_id`) REFERENCES `monitoring_issues`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "monitoring_events_status_code_check" CHECK("__new_monitoring_events"."status_code" = 0 OR "__new_monitoring_events"."status_code" BETWEEN 100 AND 599)
) STRICT;
--> statement-breakpoint
INSERT INTO `__new_monitoring_events`("id", "issue_id", "at", "request_id", "user_id", "status_code", "stack", "context") SELECT "id", "issue_id", "at", "request_id", "user_id", "status_code", "stack", "context" FROM `monitoring_events`;--> statement-breakpoint
DROP TABLE `monitoring_events`;--> statement-breakpoint
ALTER TABLE `__new_monitoring_events` RENAME TO `monitoring_events`;--> statement-breakpoint
CREATE INDEX `idx_monitoring_events_issue_at` ON `monitoring_events` (`issue_id`,`at`);--> statement-breakpoint
CREATE INDEX `idx_monitoring_events_at` ON `monitoring_events` (`at`);--> statement-breakpoint
CREATE TABLE `__new_monitoring_issues` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`fingerprint` text NOT NULL,
	`origin` text DEFAULT 'server' NOT NULL,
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
	`reopened_at` text,
	`reopen_count` integer DEFAULT 0 NOT NULL,
	`dismissed_count` integer DEFAULT 0 NOT NULL,
	`last_alert_at` text,
	CONSTRAINT "monitoring_issues_status_check" CHECK("__new_monitoring_issues"."status" IN ('open', 'resolved', 'ignored')),
	CONSTRAINT "monitoring_issues_origin_check" CHECK("__new_monitoring_issues"."origin" IN ('server', 'client')),
	CONSTRAINT "monitoring_issues_counters_check" CHECK("__new_monitoring_issues"."count" >= 0 AND "__new_monitoring_issues"."reopen_count" >= 0 AND "__new_monitoring_issues"."dismissed_count" >= 0)
) STRICT;
--> statement-breakpoint
INSERT INTO `__new_monitoring_issues`("id", "fingerprint", "origin", "code", "method", "route", "message", "top_frame", "count", "first_seen", "last_seen", "status", "resolved_at", "resolved_by", "reopened_at", "reopen_count", "dismissed_count", "last_alert_at") SELECT "id", "fingerprint", "origin", "code", "method", "route", "message", "top_frame", "count", "first_seen", "last_seen", "status", "resolved_at", "resolved_by", "reopened_at", "reopen_count", "dismissed_count", "last_alert_at" FROM `monitoring_issues`;--> statement-breakpoint
DROP TABLE `monitoring_issues`;--> statement-breakpoint
ALTER TABLE `__new_monitoring_issues` RENAME TO `monitoring_issues`;--> statement-breakpoint
CREATE INDEX `idx_monitoring_issues_last_seen` ON `monitoring_issues` (`last_seen`);--> statement-breakpoint
CREATE INDEX `idx_monitoring_issues_status_last_seen` ON `monitoring_issues` (`status`,`last_seen`);--> statement-breakpoint
CREATE UNIQUE INDEX `monitoring_issues_fingerprint_unique` ON `monitoring_issues` (`fingerprint`);--> statement-breakpoint
CREATE TABLE `__new_request_stats` (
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
	PRIMARY KEY(`day`, `method`, `route`),
	CONSTRAINT "request_stats_counters_check" CHECK("__new_request_stats"."count" >= 0 AND "__new_request_stats"."errors" >= 0 AND "__new_request_stats"."total_ms" >= 0 AND "__new_request_stats"."max_ms" >= 0 AND "__new_request_stats"."slow_count" >= 0 AND "__new_request_stats"."ms_le_50" >= 0 AND "__new_request_stats"."ms_le_100" >= 0 AND "__new_request_stats"."ms_le_300" >= 0 AND "__new_request_stats"."ms_le_1000" >= 0)
) STRICT;
--> statement-breakpoint
INSERT INTO `__new_request_stats`("day", "method", "route", "count", "errors", "total_ms", "max_ms", "slow_count", "ms_le_50", "ms_le_100", "ms_le_300", "ms_le_1000") SELECT "day", "method", "route", "count", "errors", "total_ms", "max_ms", "slow_count", "ms_le_50", "ms_le_100", "ms_le_300", "ms_le_1000" FROM `request_stats`;--> statement-breakpoint
DROP TABLE `request_stats`;--> statement-breakpoint
ALTER TABLE `__new_request_stats` RENAME TO `request_stats`;--> statement-breakpoint
CREATE INDEX `idx_request_stats_day` ON `request_stats` (`day`);--> statement-breakpoint
CREATE TABLE `__new_telegram_bots` (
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
	FOREIGN KEY (`adf_id`) REFERENCES `adfs`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "telegram_bots_estat_check" CHECK("__new_telegram_bots"."estat" IN ('NO_CONFIGURAT', 'BOT_CONFIGURAT', 'GRUP_PENDENT', 'CONFIGURAT', 'DESACTIVAT'))
) STRICT;
--> statement-breakpoint
INSERT INTO `__new_telegram_bots`("id", "adf_id", "bot_id", "bot_username", "bot_name", "token_enc", "webhook_secret", "chat_id", "group_name", "estat", "created_at", "updated_at") SELECT "id", "adf_id", "bot_id", "bot_username", "bot_name", "token_enc", "webhook_secret", "chat_id", "group_name", "estat", "created_at", "updated_at" FROM `telegram_bots`;--> statement-breakpoint
DROP TABLE `telegram_bots`;--> statement-breakpoint
ALTER TABLE `__new_telegram_bots` RENAME TO `telegram_bots`;--> statement-breakpoint
CREATE UNIQUE INDEX `telegram_bots_adf_id_unique` ON `telegram_bots` (`adf_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `telegram_bots_bot_id_unique` ON `telegram_bots` (`bot_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `telegram_bots_chat_id_unique` ON `telegram_bots` (`chat_id`);--> statement-breakpoint
CREATE TABLE `__new_user_activity_daily` (
	`day` text NOT NULL,
	`user_id` text NOT NULL,
	`requests` integer DEFAULT 0 NOT NULL,
	`last_at` text,
	PRIMARY KEY(`day`, `user_id`),
	CONSTRAINT "user_activity_daily_requests_check" CHECK("__new_user_activity_daily"."requests" >= 0)
) STRICT;
--> statement-breakpoint
INSERT INTO `__new_user_activity_daily`("day", "user_id", "requests", "last_at") SELECT "day", "user_id", "requests", "last_at" FROM `user_activity_daily`;--> statement-breakpoint
DROP TABLE `user_activity_daily`;--> statement-breakpoint
ALTER TABLE `__new_user_activity_daily` RENAME TO `user_activity_daily`;--> statement-breakpoint
CREATE TABLE `__new_users` (
	`id` text PRIMARY KEY NOT NULL,
	`username` text NOT NULL,
	`password_hash` text NOT NULL,
	`token_version` integer DEFAULT 0 NOT NULL,
	`adf_id` integer,
	`role` text DEFAULT 'voluntari',
	`created_at` text DEFAULT CURRENT_TIMESTAMP,
	FOREIGN KEY (`adf_id`) REFERENCES `adfs`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "users_role_check" CHECK("__new_users"."role" IN ('admin', 'coordinador', 'voluntari')),
	CONSTRAINT "users_token_version_check" CHECK("__new_users"."token_version" >= 0)
) STRICT;
--> statement-breakpoint
INSERT INTO `__new_users`("id", "username", "password_hash", "token_version", "adf_id", "role", "created_at") SELECT "id", "username", "password_hash", "token_version", "adf_id", "role", "created_at" FROM `users`;--> statement-breakpoint
DROP TABLE `users`;--> statement-breakpoint
ALTER TABLE `__new_users` RENAME TO `users`;--> statement-breakpoint
CREATE INDEX `idx_users_username` ON `users` (`username`);--> statement-breakpoint
CREATE INDEX `idx_users_adf` ON `users` (`adf_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `users_username_unique` ON `users` (`username`);
--> statement-breakpoint
PRAGMA foreign_key_check;
