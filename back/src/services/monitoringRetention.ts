// Retenció diària del monitoratge. Viu fora del plugin de mètriques perquè el
// plugin només ha de comptar peticions; el que caduca (i el que s'ha de
// minimitzar) té la seva pròpia hora i la seva pròpia política (ADR 0019).
import { AuditRepository } from "../db/repositories/auditRepository.js";
import { JobsRepository } from "../db/repositories/jobsRepository.js";
import { MonitoringRepository } from "../db/repositories/monitoringRepository.js";
import { logger } from "../utils/logger.js";
import { defaultDeps, type ServiceDeps } from "./deps.js";
import { reconcileAttachmentFiles } from "./federationAttachmentStore.js";
import { dayOf, subtractDays } from "./monitoring/dates.js";

const log = logger.child({ module: "monitoring", operation: "retention" });

/**
 * Dies que es guarden les dades de cada taula (ADR 0019, ADR 0022 i ADR 0032).
 * Els accessos són dades personals: 90 dies, i la IP sencera només 30.
 */
const RETENTION_DAYS = {
  events: 30,
  access: 90,
  summaries: 400,
  audit: 400,
  auditHidrants: 365 * 5,
  // Jobs acabats (push d'OSM): el resultat ja és a `hidrants` i al log (ADR 0020).
  jobs: 30,
} as const;

/** Als 30 dies, la IP es trunca (/24 o /64) i l'agent s'esborra. */
const MINIMIZE_DAYS = 30;

/** Hora local a partir de la qual es pot fer la retenció (després dels backups de les 04:00). */
const RETENTION_MINUTE_OF_DAY = 4 * 60 + 15;

/** Hora local en format `HH:mm` de 24 hores. */
const TIME_FORMAT = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/Madrid",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/**
 * Retenció: un cop al dia, a partir de les 04:15 locals (després dels backups de les 04:00).
 * Els errors agrupats (`monitoring_issues`) no s'esborren mai. Retorna si ha
 * corregut, que és el que comproven els tests.
 */
export function runRetentionIfDue(deps: ServiceDeps = defaultDeps): boolean {
  const now = deps.clock.nowIso();
  const today = dayOf(now);

  const last = MonitoringRepository.getMeta("last_retention_at");
  if (last && dayOf(last) === today) {
    return false;
  }
  const [hour, minute] = TIME_FORMAT.format(new Date(now)).split(":").map(Number);
  if ((hour ?? 0) * 60 + (minute ?? 0) < RETENTION_MINUTE_OF_DAY) {
    return false;
  }

  const result = MonitoringRepository.applyRetention({
    now,
    eventsBefore: `${subtractDays(today, RETENTION_DAYS.events)}T00:00:00.000Z`,
    accessBefore: `${subtractDays(today, RETENTION_DAYS.access)}T00:00:00.000Z`,
    statsBefore: subtractDays(today, RETENTION_DAYS.summaries),
    activityBefore: subtractDays(today, RETENTION_DAYS.summaries),
    minimizeBefore: `${subtractDays(today, MINIMIZE_DAYS)}T00:00:00.000Z`,
  });

  // L'auditoria general es guarda com els resums, 400 dies (ADR 0022): porta
  // noms d'usuari i accions d'administració. Les revisions dels hidrants són
  // manteniment i es guarden 5 anys (ADR 0032).
  const cut = (days: number) => `${subtractDays(today, days)}T00:00:00.000Z`;
  const auditRows = AuditRepository.purgeBefore(cut(RETENTION_DAYS.audit), {
    exceptEntity: "hidrant",
  });
  const hidrantRows = AuditRepository.purgeEntityBefore(
    "hidrant",
    cut(RETENTION_DAYS.auditHidrants),
  );
  // Els jobs vius (cua o en curs) no s'esborren mai; només els acabats i vells.
  const jobRows = JobsRepository.purgeFinishedBefore(subtractDays(today, RETENTION_DAYS.jobs));

  // Reconciliació diària dels adjunts de comunicats (ADR 0041): esborra els
  // fitxers orfes sense fila a la BD.
  try {
    const attachments = reconcileAttachmentFiles();
    log.info({ attachments }, "Adjunts reconciliats");
  } catch (err) {
    log.warn({ err }, "No s'han pogut reconciliar els adjunts");
  }

  log.info(
    { ...result, audit: auditRows, auditHidrants: hidrantRows, jobs: jobRows },
    "Retenció del monitoratge aplicada",
  );
  return true;
}
