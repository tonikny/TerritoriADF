-- Ús dels motors de mapa (V4-20): sumes diàries anònimes, per motor i motiu.
--
-- Taula nova, escrita a mà sobre el que va generar `drizzle-kit generate`: com
-- la `0019` i la `0020`, el `CREATE TABLE` ha de portar `STRICT` (l'eina no
-- l'escriu) i `database.test.ts` ho vigila. No reconstrueix cap taula existent,
-- així que no cal còpia ni `foreign_key_check`.
CREATE TABLE `map_engine_daily` (
	`day` text NOT NULL,
	`engine` text NOT NULL,
	`reason` text NOT NULL,
	`count` integer DEFAULT 0 NOT NULL,
	PRIMARY KEY(`day`, `engine`, `reason`),
	CONSTRAINT "map_engine_daily_engine_check" CHECK("map_engine_daily"."engine" IN ('maplibre', 'leaflet')),
	CONSTRAINT "map_engine_daily_reason_check" CHECK("map_engine_daily"."reason" IN ('url', 'session_fallback', 'preference', 'webgl2', 'no-webgl2', 'failure')),
	CONSTRAINT "map_engine_daily_count_check" CHECK("map_engine_daily"."count" >= 0)
) STRICT;
--> statement-breakpoint
CREATE INDEX `idx_map_engine_daily_day` ON `map_engine_daily` (`day`);
