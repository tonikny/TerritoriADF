-- Jobs del backend (V4-03, ADR 0020): el push d'OSM deixa de viure dins de la
-- petició. La fila és la font de veritat del progrés i de l'estat; el worker
-- del procés la llegeix i l'actualitza.
--
-- `idempotency_key` és única però nullable: dos clients sense clau conviuen i un
-- reintent amb la mateixa clau troba el job anterior. Les claus `CHECK` venen de
-- les constants de `@territoriadf/contracts/sync`, com a la resta de l'esquema.
--
-- Escrita a mà sobre el que va generar `drizzle-kit generate`: l'eina deixa el
-- `CREATE TABLE` sense `STRICT`, i totes les taules del projecte en són.
CREATE TABLE `jobs` (
	`id` text PRIMARY KEY NOT NULL,
	`kind` text NOT NULL,
	`status` text DEFAULT 'queued' NOT NULL,
	`idempotency_key` text,
	`requested_by` text NOT NULL,
	`adf_id` integer,
	`ids` text,
	`progress` text,
	`result` text,
	`error` text,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	`started_at` text,
	`finished_at` text,
	CONSTRAINT "jobs_kind_check" CHECK("jobs"."kind" IN ('osm_push')),
	CONSTRAINT "jobs_status_check" CHECK("jobs"."status" IN ('queued', 'running', 'done', 'failed'))
) STRICT;
--> statement-breakpoint
CREATE INDEX `idx_jobs_status` ON `jobs` (`status`);--> statement-breakpoint
CREATE INDEX `idx_jobs_created_at` ON `jobs` (`created_at`);--> statement-breakpoint
CREATE UNIQUE INDEX `jobs_idempotency_key_unique` ON `jobs` (`idempotency_key`);
