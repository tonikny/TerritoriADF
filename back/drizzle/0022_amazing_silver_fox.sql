-- Casos de Leaflet (V4-20): la taula deixa de tenir la columna `engine`, perquè
-- el comptador només rep casos de Leaflet. També cauen els motius que ja no
-- s'envien mai (`webgl2`) i s'hi afegeix `url`, que sí que es pot enviar.
--
-- Escrita a mà sobre el que va generar `drizzle-kit generate`: l'eina deixa el
-- `CREATE TABLE` sense `STRICT`, hi posa `PRAGMA foreign_keys=OFF/ON`, que dins
-- de la transacció del migrador no fa res, i copia fila a fila. Aquí la còpia
-- agrupa per `(day, reason)`: si un dia hi havia files de dos motors amb el
-- mateix motiu, la clau nova no les admet i s'han de sumar. Les files de
-- MapLibre, si n'hi havia, queden fora: no són casos de Leaflet.
PRAGMA foreign_key_check;
--> statement-breakpoint
CREATE TABLE `__new_map_engine_daily` (
	`day` text NOT NULL,
	`reason` text NOT NULL,
	`count` integer DEFAULT 0 NOT NULL,
	PRIMARY KEY(`day`, `reason`),
	CONSTRAINT "map_engine_daily_reason_check" CHECK("__new_map_engine_daily"."reason" IN ('url', 'session_fallback', 'preference', 'no-webgl2', 'failure')),
	CONSTRAINT "map_engine_daily_count_check" CHECK("__new_map_engine_daily"."count" >= 0)
) STRICT;
--> statement-breakpoint
INSERT INTO `__new_map_engine_daily`("day", "reason", "count") SELECT "day", "reason", sum("count") FROM `map_engine_daily` WHERE "engine" = 'leaflet' GROUP BY "day", "reason";--> statement-breakpoint
DROP TABLE `map_engine_daily`;--> statement-breakpoint
ALTER TABLE `__new_map_engine_daily` RENAME TO `map_engine_daily`;--> statement-breakpoint
CREATE INDEX `idx_map_engine_daily_day` ON `map_engine_daily` (`day`);
--> statement-breakpoint
PRAGMA foreign_key_check;
