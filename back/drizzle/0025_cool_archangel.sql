-- Senyal de vida del push d'OSM (V4-03, ADR 0020): el worker la refresca cada
-- 30 s i la recuperació d'arrencada només reprèn els `running` sense senyal
-- recent. Amb això, dos processos sobre la mateixa BD no es prenen la feina.
ALTER TABLE `jobs` ADD `heartbeat_at` text;
