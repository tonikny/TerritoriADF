import { index, unique, primaryKey, check } from "drizzle-orm/sqlite-core";
import { sql } from "drizzle-orm";
import { SYNC_JOB_KINDS, SYNC_JOB_STATUSES, SYNC_STATUSES } from "@territoriadf/contracts/sync";
import {
  ACCESS_EVENT_KINDS,
  ACCESS_EVENT_RESULTS,
  LEAFLET_CASE_REASONS,
  MONITORING_ISSUE_ORIGINS,
  MONITORING_ISSUE_STATUSES,
} from "@territoriadf/contracts/monitoring";
import {
  AGENDA_REMINDER_MAX_MINUTES,
  AGENDA_TIPUS,
  AGENDA_VISIBILITATS,
} from "@territoriadf/contracts/agenda";
import { AUDIT_ENTITIES } from "@territoriadf/contracts/audit";
import { FEDERATION_ATTACHMENT_TYPES } from "@territoriadf/contracts/federations";
import { FEDERATION_ROLES } from "@territoriadf/contracts/permissions";
import type { SQLiteColumn } from "drizzle-orm/sqlite-core";

/**
 * Regles físiques de les taules: índexs, claus úniques, claus primàries
 * compostes i claus `CHECK`.
 *
 * Viuen aquí i no a `schema.ts` perquè aquell fitxer té un sostre de `max-lines`
 * (V7-05) i les taules noves no hi han de fer créixer el compte. `schema.ts` en
 * fa una crida per taula; el resultat és el mateix DDL que si hi fossin escrites
 * a dins (`drizzle-kit generate` no veu cap diferència).
 *
 * Les claus `CHECK` (V4-10) defensen a la BD el que una consulta, una unió del
 * contracte o un rang geogràfic donen per fet: l'`enum` de Drizzle només és un
 * tipus de TypeScript i no arriba al DDL. Les llistes surten de les constants de
 * `@territoriadf/contracts` per no tenir-les duplicades.
 */
type Cols<TKeys extends string> = Record<TKeys, SQLiteColumn>;

const inList = (values: readonly string[]) =>
  sql.raw(values.map((value) => `'${value}'`).join(", "));

export function adfConstraints(t: Cols<"federation_id">) {
  return { federationIdx: index("idx_adfs_federation").on(t.federation_id) };
}

export function hidrantConstraints(t: Cols<"adf_id" | "osm_id" | "sync_status" | "lat" | "lon">) {
  return {
    adfIdx: index("idx_hidrants_adf").on(t.adf_id),
    osmIdIdx: index("idx_hidrants_osm_id").on(t.osm_id),
    syncStatusIdx: index("idx_hidrants_sync_status").on(t.sync_status),
    syncStatusCheck: check(
      "hidrants_sync_status_check",
      sql`${t.sync_status} IN (${inList(SYNC_STATUSES)})`,
    ),
    // Una coordenada fora de rang no es pot pintar ni enviar a OSM.
    latCheck: check("hidrants_lat_check", sql`${t.lat} BETWEEN -90 AND 90`),
    lonCheck: check("hidrants_lon_check", sql`${t.lon} BETWEEN -180 AND 180`),
  };
}

export function userConstraints(t: Cols<"username" | "adf_id" | "role" | "token_version">) {
  return {
    usernameIdx: index("idx_users_username").on(t.username),
    adfIdx: index("idx_users_adf").on(t.adf_id),
    unq: unique().on(t.username),
    roleCheck: check("users_role_check", sql`${t.role} IN ('admin', 'coordinador', 'voluntari')`),
    tokenVersionCheck: check("users_token_version_check", sql`${t.token_version} >= 0`),
  };
}

export function accessTokenConstraints(t: Cols<"code_hash" | "user_id">) {
  return {
    codeUnq: unique().on(t.code_hash), // un sol ús
    userIdIdx: index("idx_access_tokens_user_id").on(t.user_id),
  };
}

export function mqttUserConstraints(t: Cols<"user_id" | "mqtt_username">) {
  return {
    userIdIdx: index("idx_mqtt_users_user_id").on(t.user_id),
    mqttUsernameUnq: unique().on(t.mqtt_username),
  };
}

export function incidenciaConstraints(
  t: Cols<"adf_id" | "estat" | "prioritat" | "precisio" | "visibilitat" | "lat" | "lon">,
) {
  return {
    adfIdx: index("idx_incidencies_adf").on(t.adf_id),
    estatIdx: index("idx_incidencies_estat").on(t.estat),
    estatCheck: check(
      "incidencies_estat_check",
      sql`${t.estat} IN ('CREAT', 'EN_PROGRES', 'RESOLT', 'TANCAT')`,
    ),
    prioritatCheck: check(
      "incidencies_prioritat_check",
      sql`${t.prioritat} IN ('BAIXA', 'MITJANA', 'ALTA')`,
    ),
    precisioCheck: check(
      "incidencies_precisio_check",
      sql`${t.precisio} IN ('DESCONEGUDA', 'MUNICIPI', 'AREA', 'EXACTA')`,
    ),
    visibilitatCheck: check(
      "incidencies_visibilitat_check",
      sql`${t.visibilitat} IN ('PUBLICA', 'TOTES_ADFS', 'ADF_PRIVADA')`,
    ),
    latCheck: check("incidencies_lat_check", sql`${t.lat} BETWEEN -90 AND 90`),
    lonCheck: check("incidencies_lon_check", sql`${t.lon} BETWEEN -180 AND 180`),
  };
}

export function incidenciaEventConstraints(t: Cols<"incidencia_id">) {
  return { incidenciaIdx: index("idx_events_incidencia").on(t.incidencia_id) };
}

export function telegramBotConstraints(t: Cols<"adf_id" | "bot_id" | "chat_id" | "estat">) {
  return {
    adfUnq: unique().on(t.adf_id), // una ADF = un bot actiu
    botUnq: unique().on(t.bot_id), // un bot = una ADF
    chatUnq: unique().on(t.chat_id), // un grup = una ADF
    estatCheck: check(
      "telegram_bots_estat_check",
      sql`${t.estat} IN ('NO_CONFIGURAT', 'BOT_CONFIGURAT', 'GRUP_PENDENT', 'CONFIGURAT', 'DESACTIVAT')`,
    ),
  };
}

export function telegramLinkConstraints(t: Cols<"code_hash">) {
  return { codeUnq: unique().on(t.code_hash) }; // un sol ús
}

export function monitoringIssueConstraints(
  t: Cols<
    "fingerprint" | "last_seen" | "status" | "origin" | "count" | "reopen_count" | "dismissed_count"
  >,
) {
  return {
    fingerprintUnq: unique().on(t.fingerprint),
    lastSeenIdx: index("idx_monitoring_issues_last_seen").on(t.last_seen),
    // El panell filtra per estat i ordena per `last_seen` (ADR 0025, M-08).
    statusLastSeenIdx: index("idx_monitoring_issues_status_last_seen").on(t.status, t.last_seen),
    statusCheck: check(
      "monitoring_issues_status_check",
      sql`${t.status} IN (${inList(MONITORING_ISSUE_STATUSES)})`,
    ),
    originCheck: check(
      "monitoring_issues_origin_check",
      sql`${t.origin} IN (${inList(MONITORING_ISSUE_ORIGINS)})`,
    ),
    // Un comptador negatiu faria que el panell digués «−3 ocurrències».
    countersCheck: check(
      "monitoring_issues_counters_check",
      sql`${t.count} >= 0 AND ${t.reopen_count} >= 0 AND ${t.dismissed_count} >= 0`,
    ),
  };
}

export function monitoringEventConstraints(t: Cols<"issue_id" | "at" | "status_code">) {
  return {
    issueAtIdx: index("idx_monitoring_events_issue_at").on(t.issue_id, t.at),
    atIdx: index("idx_monitoring_events_at").on(t.at),
    // `0` és un error del navegador: no hi ha cap resposta HTTP darrere.
    statusCodeCheck: check(
      "monitoring_events_status_code_check",
      sql`${t.status_code} = 0 OR ${t.status_code} BETWEEN 100 AND 599`,
    ),
  };
}

export function accessEventConstraints(t: Cols<"at" | "user_id" | "kind" | "result">) {
  return {
    atIdx: index("idx_access_events_at").on(t.at),
    userAtIdx: index("idx_access_events_user_at").on(t.user_id, t.at),
    // El resum compta per resultat en una finestra de temps (ADR 0025, M-08).
    resultAtIdx: index("idx_access_events_result_at").on(t.result, t.at),
    kindCheck: check("access_events_kind_check", sql`${t.kind} IN (${inList(ACCESS_EVENT_KINDS)})`),
    resultCheck: check(
      "access_events_result_check",
      sql`${t.result} IN (${inList(ACCESS_EVENT_RESULTS)})`,
    ),
  };
}

export function requestStatsConstraints(
  t: Cols<
    | "day"
    | "method"
    | "route"
    | "count"
    | "errors"
    | "total_ms"
    | "max_ms"
    | "slow_count"
    | "ms_le_50"
    | "ms_le_100"
    | "ms_le_300"
    | "ms_le_1000"
  >,
) {
  return {
    dayIdx: index("idx_request_stats_day").on(t.day),
    pk: primaryKey({ columns: [t.day, t.method, t.route] }),
    // Els buckets de latència i els comptadors només sumen.
    countersCheck: check(
      "request_stats_counters_check",
      sql`${t.count} >= 0 AND ${t.errors} >= 0 AND ${t.total_ms} >= 0 AND ${t.max_ms} >= 0 AND ${t.slow_count} >= 0 AND ${t.ms_le_50} >= 0 AND ${t.ms_le_100} >= 0 AND ${t.ms_le_300} >= 0 AND ${t.ms_le_1000} >= 0`,
    ),
  };
}

export function mapEngineConstraints(t: Cols<"day" | "reason" | "count">) {
  return {
    dayIdx: index("idx_map_engine_daily_day").on(t.day),
    pk: primaryKey({ columns: [t.day, t.reason] }),
    reasonCheck: check(
      "map_engine_daily_reason_check",
      sql`${t.reason} IN (${inList(LEAFLET_CASE_REASONS)})`,
    ),
    countCheck: check("map_engine_daily_count_check", sql`${t.count} >= 0`),
  };
}

export function userActivityConstraints(t: Cols<"day" | "user_id" | "requests">) {
  return {
    pk: primaryKey({ columns: [t.day, t.user_id] }),
    requestsCheck: check("user_activity_daily_requests_check", sql`${t.requests} >= 0`),
  };
}

export function jobConstraints(t: Cols<"kind" | "status" | "idempotency_key" | "created_at">) {
  return {
    statusIdx: index("idx_jobs_status").on(t.status),
    createdAtIdx: index("idx_jobs_created_at").on(t.created_at),
    // Els NULL no compten a l'índex únic: dos jobs sense clau conviuen.
    idempotencyUnq: unique().on(t.idempotency_key),
    kindCheck: check("jobs_kind_check", sql`${t.kind} IN (${inList(SYNC_JOB_KINDS)})`),
    statusCheck: check("jobs_status_check", sql`${t.status} IN (${inList(SYNC_JOB_STATUSES)})`),
  };
}

export function agendaEventConstraints(
  t: Cols<
    | "adf_id"
    | "federation_id"
    | "tipus"
    | "visibilitat"
    | "tot_el_dia"
    | "inici"
    | "fi"
    | "recordatori_minuts"
  >,
) {
  return {
    adfIniciIdx: index("idx_agenda_events_adf_inici").on(t.adf_id, t.inici),
    federationIniciIdx: index("idx_agenda_events_federation_inici").on(t.federation_id, t.inici),
    tipusCheck: check("agenda_events_tipus_check", sql`${t.tipus} IN (${inList(AGENDA_TIPUS)})`),
    visibilitatCheck: check(
      "agenda_events_visibilitat_check",
      sql`${t.visibilitat} IN (${inList(AGENDA_VISIBILITATS)})`,
    ),
    // Un esdeveniment de federació necessita federació, i només ells en porten.
    federacioCheck: check(
      "agenda_events_federacio_check",
      sql`(${t.visibilitat} = 'FEDERACIO' AND ${t.federation_id} IS NOT NULL) OR (${t.visibilitat} <> 'FEDERACIO' AND ${t.federation_id} IS NULL)`,
    ),
    totElDiaCheck: check("agenda_events_tot_el_dia_check", sql`${t.tot_el_dia} IN (0, 1)`),
    // El text ISO UTC en compara bé: una activitat no pot acabar abans de començar.
    rangCheck: check("agenda_events_rang_check", sql`${t.fi} >= ${t.inici}`),
    recordatoriCheck: check(
      "agenda_events_recordatori_check",
      sql`${t.recordatori_minuts} IS NULL OR (${t.recordatori_minuts} >= 1 AND ${t.recordatori_minuts} <= ${sql.raw(String(AGENDA_REMINDER_MAX_MINUTES))})`,
    ),
  };
}

export function federationMemberConstraints(t: Cols<"federation_id" | "role">) {
  return {
    federationIdx: index("idx_federation_members_federation").on(t.federation_id),
    roleCheck: check(
      "federation_members_role_check",
      sql`${t.role} IN (${inList(FEDERATION_ROLES)})`,
    ),
  };
}

export function federationAnnouncementConstraints(
  t: Cols<"federation_id" | "creat_at" | "titol" | "cos">,
) {
  return {
    federationCreatedIdx: index("idx_federation_announcements_federation_created").on(
      t.federation_id,
      t.creat_at,
    ),
    titolCheck: check("federation_announcements_titol_check", sql`length(trim(${t.titol})) > 0`),
    cosCheck: check("federation_announcements_cos_check", sql`length(trim(${t.cos})) > 0`),
  };
}

export function federationAnnouncementAdfConstraints(t: Cols<"announcement_id" | "adf_id">) {
  return {
    pk: primaryKey({ columns: [t.announcement_id, t.adf_id] }),
    adfIdx: index("idx_federation_announcement_adfs_adf").on(t.adf_id),
  };
}

export function federationAnnouncementReadConstraints(t: Cols<"announcement_id" | "user_id">) {
  return {
    pk: primaryKey({ columns: [t.announcement_id, t.user_id] }),
    userIdx: index("idx_federation_announcement_reads_user").on(t.user_id),
  };
}

export function federationAnnouncementAttachmentConstraints(t: Cols<"mime_type" | "size">) {
  return {
    mimeCheck: check(
      "federation_announcement_attachments_mime_check",
      sql`${t.mime_type} IN (${inList(FEDERATION_ATTACHMENT_TYPES)})`,
    ),
    sizeCheck: check("federation_announcement_attachments_size_check", sql`${t.size} > 0`),
  };
}

export function agendaEventAttendeeConstraints(t: Cols<"event_id" | "user_id">) {
  const userIdx = index("idx_agenda_event_attendees_user").on(t.user_id);
  return { pk: primaryKey({ columns: [t.event_id, t.user_id] }), userIdx };
}

export function agendaTaskConstraints(t: Cols<"adf_id" | "data" | "feta">) {
  return {
    adfIdx: index("idx_agenda_tasks_adf").on(t.adf_id),
    fetaCheck: check("agenda_tasks_feta_check", sql`${t.feta} IN (0, 1)`),
    dataCheck: check(
      "agenda_tasks_data_check",
      sql`${t.data} IS NULL OR ${t.data} GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'`,
    ),
  };
}

export function agendaTaskAssigneeConstraints(t: Cols<"task_id" | "user_id">) {
  return {
    pk: primaryKey({ columns: [t.task_id, t.user_id] }),
    userIdx: index("idx_agenda_task_assignees_user").on(t.user_id),
  };
}
export function auditLogConstraints(t: Cols<"at" | "entity" | "entity_id" | "adf_id">) {
  return {
    atIdx: index("idx_audit_log_at").on(t.at),
    entityIdx: index("idx_audit_log_entity_entity_id").on(t.entity, t.entity_id),
    adfAtIdx: index("idx_audit_log_adf_at").on(t.adf_id, t.at),
    // La lectura es filtra per entitat: una fila amb una entitat desconeguda no
    // sortiria a cap filtre i el rastre quedaria mut.
    entityCheck: check("audit_log_entity_check", sql`${t.entity} IN (${inList(AUDIT_ENTITIES)})`),
  };
}
