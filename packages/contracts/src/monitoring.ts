// Monitoratge intern: errors agrupats, accessos, resum de peticions i estat del
// propi monitor. Els tipus són ací perquè el backend (repositori i API) i el
// frontend pinten el mateix; les taules viuen a `back/src/db/schema.ts`.

/** Estat d'un error agrupat: `open` fins que l'admin el marca. */
export const MONITORING_ISSUE_STATUSES = ["open", "resolved", "ignored"] as const;

export type MonitoringIssueStatus = (typeof MONITORING_ISSUE_STATUSES)[number];

/** Tipus d'event d'accés registrat a `access_events`. */
export const ACCESS_EVENT_KINDS = ["login", "logout", "password_change", "access_link"] as const;

export type AccessEventKind = (typeof ACCESS_EVENT_KINDS)[number];

/** Resultat d'un event d'accés: `blocked` és el fre de força bruta (429). */
export const ACCESS_EVENT_RESULTS = ["ok", "fail", "blocked"] as const;

export type AccessEventResult = (typeof ACCESS_EVENT_RESULTS)[number];

/**
 * Context d'una ocurrència d'error. Mai el cos de la petició ni cap credencial:
 * només el que ajuda a reproduir-la.
 */
export interface MonitoringEventContext {
  /** Paràmetres de ruta, ja resolts (`/api/hidrants/:id` → `{ id: "abc" }`). */
  params?: Record<string, string>;
  /** Claus de la query string, **sense valors** (poden ser dades personals). */
  query?: string[];
  content_type?: string;
}

/**
 * Origen d'un error agrupat: el backend (`server`) o el navegador (`client`,
 * `POST /api/client-errors`). El panell els pinta igual, però amb etiqueta.
 */
export const MONITORING_ISSUE_ORIGINS = ["server", "client"] as const;

export type MonitoringIssueOrigin = (typeof MONITORING_ISSUE_ORIGINS)[number];

/** Fila de `monitoring_issues`: un error agrupat pel fingerprint. */
export interface MonitoringIssue {
  id: number;
  fingerprint: string;
  /** `server` (backend) o `client` (navegador). */
  origin: MonitoringIssueOrigin;
  code: string;
  method: string;
  route: string;
  message: string | null;
  top_frame: string | null;
  count: number;
  first_seen: string;
  last_seen: string;
  status: MonitoringIssueStatus;
  resolved_at: string | null;
  resolved_by: string | null;
  last_alert_at: string | null;
  /** Última reobertura automàtica (ADR 0026); `null` si no n'hi ha hagut cap. */
  reopened_at: string | null;
  /** Vegades que un error `resolved` ha tornat i s'ha reobert sol. */
  reopen_count: number;
  /** `count` en el moment d'ignorar: el que hi hagi de més són ocurrències noves. */
  dismissed_count: number;
}

/** Fila de `monitoring_events`: una ocurrència completa d'un error agrupat. */
export interface MonitoringEvent {
  id: string;
  issue_id: number;
  at: string;
  request_id: string | null;
  user_id: string | null;
  status_code: number;
  stack: string | null;
  context: MonitoringEventContext;
}

/** Fila de `access_events`: qui ha entrat, quan i amb quin resultat. */
export interface AccessEvent {
  at: string;
  kind: AccessEventKind;
  result: AccessEventResult;
  user_id: string | null;
  username: string | null;
  ip: string | null;
  user_agent: string | null;
  request_id: string | null;
}

/**
 * Fila de `request_stats`: el resum d'un dia, mètode i plantilla de ruta. Els
 * quatre comptadors `ms_le_*` són acumulats i donen el p95 amb un error màxim
 * de mig bucket, sense desar cap petició.
 */
export interface RequestStat {
  /** `YYYY-MM-DD` en hora local d'Europa/Madrid. */
  day: string;
  method: string;
  /** Plantilla de ruta; els 404 de rutes inexistents van a `<unmatched>`. */
  route: string;
  count: number;
  errors: number;
  total_ms: number;
  max_ms: number;
  slow_count: number;
  ms_le_50: number;
  ms_le_100: number;
  ms_le_300: number;
  ms_le_1000: number;
}

/**
 * Per què el navegador ha acabat a Leaflet: `url` (`?engine=leaflet`),
 * `session_fallback` (la sessió ja hi va caure), `no-webgl2` (el navegador no pot
 * MapLibre) o `failure` (error fatal del motor). Els èxits de MapLibre no es
 * compten mai (vegeu `front/src/map/core/engineUsage.ts`).
 */
export const LEAFLET_CASE_REASONS = ["url", "session_fallback", "no-webgl2", "failure"] as const;

export type LeafletCaseReason = (typeof LEAFLET_CASE_REASONS)[number];

/**
 * Fila de `leaflet_daily`: casos de Leaflet del dia, per motiu. És un comptador
 * anònim: ni IP, ni usuari, ni sessió (V4-20).
 */
export interface MonitoringLeafletCase {
  reason: LeafletCaseReason;
  count: number;
}

/** Fila de `user_activity_daily`: peticions d'un usuari en un dia. */
export interface UserActivityDay {
  /** `YYYY-MM-DD` en hora local d'Europa/Madrid. */
  day: string;
  user_id: string;
  requests: number;
  last_at: string | null;
}

/** Comptadors del període que es pinten al panell. */
export interface MonitoringOverviewCounters {
  /** Totes les peticions del període, bots i 404 inclosos. */
  requests: number;
  /**
   * Peticions a rutes reals del període: el denominador de `error_rate`. Fora
   * les rutes que no existeixen (`<unmatched>`) i el sostre del buffer
   * (`<other>`), que són bots i no ús de l'API.
   */
  api_requests: number;
  /** Errors d'aquestes mateixes peticions d'API: el numerador de `error_rate`. */
  api_errors: number;
  errors: number;
  slow: number;
  /**
   * Errors per cada 1.000 peticions d'API, amb una decimal. Numerador i
   * denominador surten de les mateixes files (`api_errors` / `api_requests`).
   */
  error_rate: number;
  /** p95 aproximat de les rutes de lectura del període; `null` sense prou mostra. */
  p95_ms: number | null;
  /** Peticions a rutes que no existeixen (bots, enllaços trencats). */
  unmatched: number;
  /** Errors agrupats en estat `open`. */
  open_issues: number;
  /** Usuaris diferents amb activitat al període. */
  active_users: number;
  /** Accessos amb resultat `fail` al període (sostre de 5.000 files). */
  failed_logins: number;
  /** Accessos amb resultat `blocked` al període (sostre de 5.000 files). */
  blocked_logins: number;
}

/** Un dia de la sèrie del resum. */
export interface MonitoringDailyPoint {
  day: string;
  requests: number;
  errors: number;
}

/** Una ruta del rànquing del resum. */
export interface MonitoringRouteSummary {
  method: string;
  route: string;
  requests: number;
  errors: number;
  /** Mil·lisegons de mitjana per petició. */
  avg_ms: number;
  max_ms: number;
  slow: number;
}

/** Un usuari actiu del període. */
export interface MonitoringActiveUser {
  user_id: string;
  /** `null` si l'usuari ja no existeix: la fila d'activitat hi queda. */
  username: string | null;
  requests: number;
  last_at: string | null;
}

/** Estat del propi monitor: el que fa que una dada congelada no enganyi. */
export interface MonitoringMonitorHealth {
  /** ISO de l'última passada del buffer de mètriques. */
  last_tick_at: string | null;
  /** `YYYY-MM-DD` del darrer digest enviat. */
  last_digest_on: string | null;
  last_retention_at: string | null;
  /** `false` si falten `TELEGRAM_BOT_TOKEN` o `TELEGRAM_CHAT_ID`: alertes mudes. */
  alerts_enabled: boolean;
  /** Silenci de desplegament actiu fins a aquest ISO. */
  silenced_until: string | null;
  /**
   * Estat de la sèrie de capacitat: `ok` si l'última mostra és recent, `stale`
   * si n'hi ha però el cron s'ha aturat i `missing` si no n'hi ha cap. Amb
   * `stale` o `missing`, les regles del host no s'avaluen.
   */
  host_series: "ok" | "stale" | "missing";
  /**
   * `true` si el backend llegeix la IP real del client (`TRUST_PROXY`). Sense
   * ell, darrere d'un proxy tots els accessos porten la IP del proxy i els
   * frens per IP passen a comptar per a tota la instal·lació.
   */
  proxy_trusted: boolean;
}

/** Mida de les dades del servei: BD, WAL i fitxers d'adjunts. */
export interface MonitoringStorage {
  /** BD i WAL; `null` si no es pot mesurar. */
  database_bytes: number | null;
  /** Fitxers d'adjunts de comunicats al directori d'adjunts. */
  attachment_count: number;
  /** Bytes de tots els fitxers d'adjunts. */
  attachment_bytes: number;
  /** BD i WAL més adjunts; `null` si no es pot mesurar la BD. */
  total_bytes: number | null;
}

/** Resposta de `GET /api/monitoring/overview?days=7|30`. */
export interface MonitoringOverview {
  days: number;
  /** Primer i últim dia del període (`YYYY-MM-DD`). */
  from: string;
  to: string;
  counters: MonitoringOverviewCounters;
  /** Un punt per dia del període, buits inclosos, del més antic al més nou. */
  daily: MonitoringDailyPoint[];
  /** Les 10 rutes amb més peticions del període. */
  routes: MonitoringRouteSummary[];
  /** Els 10 usuaris amb més peticions del període. */
  users: MonitoringActiveUser[];
  /**
   * Casos de Leaflet del període, per motiu: la dada que fa decidible el futur
   * de Leaflet (V4-20). Els èxits de MapLibre no s'envien, i les càrregues sense
   * avís no hi són ni es poden deduir; per això el panell el llegeix com a ràtio
   * per cada 100 usuaris actius del període, no com a percentatge de motors.
   */
  leaflet: MonitoringLeafletCase[];
  /** Salut del propi monitor: últim tick, digest, retenció i alertes. */
  monitor: MonitoringMonitorHealth;
  /** Ocupació de `back/data/`: BD, WAL i fitxers d'adjunts. */
  storage: MonitoringStorage;
}

/** Resposta de `GET /api/monitoring/issues`. */
export interface MonitoringIssueList {
  issues: MonitoringIssue[];
  /** Errors en estat `open`, independentment del filtre de la consulta. */
  open: number;
}

/** Resposta de `GET /api/monitoring/issues/:id/events`. */
export interface MonitoringIssueEvents {
  issue: MonitoringIssue;
  events: MonitoringEvent[];
}
