-- Adjunts de comunicats en fitxers (ADR 0041): les files existents es poden
-- esborrar i la columna `data` BLOB desapareix; el contingut viu a
-- `back/data/attachments/<announcementId>`. Escrita a mà sobre el que va generar
-- `drizzle-kit generate`.
PRAGMA foreign_key_check;
--> statement-breakpoint
DELETE FROM `federation_announcement_attachments`;
--> statement-breakpoint
ALTER TABLE `federation_announcement_attachments` DROP COLUMN `data`;
--> statement-breakpoint
PRAGMA foreign_key_check;
