-- Historial de revisions dels hidrants (ADR 0032): `audit_log` guanya el nom de
-- l'actor i els canvis «abans → després».
--
-- Són dues columnes nullable i no cal reconstruir la taula: `ALTER TABLE ADD
-- COLUMN` funciona sobre una taula `STRICT` i no toca cap fila. Les files
-- anteriors queden amb `actor_name` i `details` a NULL, que és el que la fitxa
-- pinta com a «desconegut» i «sense detall».
ALTER TABLE `audit_log` ADD `actor_name` text;--> statement-breakpoint
ALTER TABLE `audit_log` ADD `details` text;
