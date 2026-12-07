import { accessRepository } from "./monitoring/access.js";
import { activityRepository } from "./monitoring/activity.js";
import { eventsRepository } from "./monitoring/events.js";
import { issuesRepository } from "./monitoring/issues.js";
import { metaRepository } from "./monitoring/meta.js";
import { retentionRepository } from "./monitoring/retention.js";
import { statsRepository } from "./monitoring/stats.js";

export type { NewMonitoringIssue } from "./monitoring/issues.js";
export type { RetentionOptions } from "./monitoring/retention.js";

/**
 * Únic accés a les taules del monitoratge.
 *
 * Els serveis hi arriben per aquest objecte i ningú no importa `db` ni
 * l'esquema (llevat de `src/scripts/`, que és l'excepció deliberada del
 * projecte). La captura decideix **quan** desa (un event complet per
 * fingerprint cada 5 min, cooldown del Telegram); el repositori només sap
 * desar-ho i llegir-ho.
 *
 * El cos viu partit per domini a `repositories/monitoring/` (errors, events,
 * accessos, resums, activitat, meta i retenció); aquest fitxer només els
 * ajunta perquè els cridadors i els tests vegin un sol objecte.
 */
export const MonitoringRepository = {
  ...issuesRepository,
  ...eventsRepository,
  ...accessRepository,
  ...statsRepository,
  ...activityRepository,
  ...metaRepository,
  ...retentionRepository,
};
