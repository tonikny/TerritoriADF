-- Renom de l'estat `OBERT` a `CREAT`: «creada i encara no tancada». SQLite no
-- pot canviar el valor per defecte ni una clau `CHECK` d'una taula existent, així
-- que cal reconstruir-la (CREATE + còpia + DROP + RENAME), com la `0019` i la
-- `0020`. Escrita a mà sobre el que va generar `drizzle-kit generate`: s'hi ha
-- afegit `STRICT`, els `PRAGMA foreign_key_check` i la conversió de les files
-- velles (vegeu `docs/DEV.md`).
PRAGMA foreign_key_check;
--> statement-breakpoint
CREATE TABLE `__new_incidencies` (
	`id` text PRIMARY KEY NOT NULL,
	`titol` text NOT NULL,
	`tipus` text NOT NULL,
	`estat` text DEFAULT 'CREAT',
	`prioritat` text DEFAULT 'MITJANA',
	`adf_id` integer,
	`lat` real NOT NULL,
	`lon` real NOT NULL,
	`precisio` text DEFAULT 'DESCONEGUDA',
	`visibilitat` text DEFAULT 'ADF_PRIVADA',
	`creat_at` text DEFAULT CURRENT_TIMESTAMP,
	`actualitzat_at` text DEFAULT CURRENT_TIMESTAMP,
	FOREIGN KEY (`adf_id`) REFERENCES `adfs`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "incidencies_estat_check" CHECK("__new_incidencies"."estat" IN ('CREAT', 'EN_PROGRES', 'RESOLT', 'TANCAT')),
	CONSTRAINT "incidencies_prioritat_check" CHECK("__new_incidencies"."prioritat" IN ('BAIXA', 'MITJANA', 'ALTA')),
	CONSTRAINT "incidencies_precisio_check" CHECK("__new_incidencies"."precisio" IN ('DESCONEGUDA', 'MUNICIPI', 'AREA', 'EXACTA')),
	CONSTRAINT "incidencies_visibilitat_check" CHECK("__new_incidencies"."visibilitat" IN ('PUBLICA', 'TOTES_ADFS', 'ADF_PRIVADA')),
	CONSTRAINT "incidencies_lat_check" CHECK("__new_incidencies"."lat" BETWEEN -90 AND 90),
	CONSTRAINT "incidencies_lon_check" CHECK("__new_incidencies"."lon" BETWEEN -180 AND 180)
) STRICT;
--> statement-breakpoint
INSERT INTO `__new_incidencies`("id", "titol", "tipus", "estat", "prioritat", "adf_id", "lat", "lon", "precisio", "visibilitat", "creat_at", "actualitzat_at") SELECT "id", "titol", "tipus", CASE WHEN "estat" = 'OBERT' THEN 'CREAT' ELSE "estat" END, "prioritat", "adf_id", "lat", "lon", "precisio", "visibilitat", "creat_at", "actualitzat_at" FROM `incidencies`;--> statement-breakpoint
DROP TABLE `incidencies`;--> statement-breakpoint
ALTER TABLE `__new_incidencies` RENAME TO `incidencies`;--> statement-breakpoint
CREATE INDEX `idx_incidencies_adf` ON `incidencies` (`adf_id`);--> statement-breakpoint
CREATE INDEX `idx_incidencies_estat` ON `incidencies` (`estat`);--> statement-breakpoint
-- La cronologia desa el codi a `dades.anterior` i `dades.nou`: sense això, un
-- canvi d'estat vell mostraria un estat que ja no existeix.
UPDATE `incidencia_events` SET `dades` = json_set(`dades`, '$.anterior', 'CREAT') WHERE `tipus_event` = 'CANVI_ESTAT' AND json_extract(`dades`, '$.anterior') = 'OBERT';--> statement-breakpoint
UPDATE `incidencia_events` SET `dades` = json_set(`dades`, '$.nou', 'CREAT') WHERE `tipus_event` = 'CANVI_ESTAT' AND json_extract(`dades`, '$.nou') = 'OBERT';--> statement-breakpoint
PRAGMA foreign_key_check;
