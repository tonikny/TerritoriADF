-- Casos de Leaflet: el motiu `preference` s'ha retirat del contracte perquè el
-- selector de motor ja no desa cap preferència. SQLite no pot canviar una clau
-- `CHECK`, així que es reconstrueix la taula i es descarten les files
-- històriques d'aquest motiu.
--
-- Escrita a mà sobre el que va generar `drizzle-kit generate`: s'hi ha afegit
-- `STRICT`, s'han tret els `PRAGMA foreign_keys` (els gestiona `runMigrations()`)
-- i s'han posat els `PRAGMA foreign_key_check` als extrems.
PRAGMA foreign_key_check;
--> statement-breakpoint
CREATE TABLE `__new_map_engine_daily` (
	`day` text NOT NULL,
	`reason` text NOT NULL,
	`count` integer DEFAULT 0 NOT NULL,
	PRIMARY KEY(`day`, `reason`),
	CONSTRAINT "map_engine_daily_reason_check" CHECK("__new_map_engine_daily"."reason" IN ('url', 'session_fallback', 'no-webgl2', 'failure')),
	CONSTRAINT "map_engine_daily_count_check" CHECK("__new_map_engine_daily"."count" >= 0)
) STRICT;
--> statement-breakpoint
INSERT INTO `__new_map_engine_daily`("day", "reason", "count") SELECT "day", "reason", "count" FROM `map_engine_daily` WHERE "reason" IN ('url', 'session_fallback', 'no-webgl2', 'failure');
--> statement-breakpoint
DROP TABLE `map_engine_daily`;
--> statement-breakpoint
ALTER TABLE `__new_map_engine_daily` RENAME TO `map_engine_daily`;
--> statement-breakpoint
CREATE INDEX `idx_map_engine_daily_day` ON `map_engine_daily` (`day`);
--> statement-breakpoint
PRAGMA foreign_key_check;
