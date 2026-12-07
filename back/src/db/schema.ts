import {
  sqliteTable,
  text,
  integer,
  real,
  unique,
  index,
  primaryKey,
} from "drizzle-orm/sqlite-core";
import { sql } from "drizzle-orm";
import { SYNC_STATUSES } from "@territoriadf/contracts/sync";
import {
  ACCESS_EVENT_KINDS,
  ACCESS_EVENT_RESULTS,
  MONITORING_ISSUE_ORIGINS,
  MONITORING_ISSUE_STATUSES,
} from "@territoriadf/contracts/monitoring";
import type { AdfBbox, AdfBoundaryFeature, AdfCenter } from "@territoriadf/contracts/adfs";
import type {
  HidrantOsmTags,
  HidrantServiceTags,
  HidrantSyncError,
} from "@territoriadf/contracts/hidrants";
import type { IncidenciaEventDades } from "@territoriadf/contracts/incidencies";
import type { MonitoringEventContext } from "@territoriadf/contracts/monitoring";

/**
 * Les columnes JSON es declaren amb `mode: "json"` i `$type<...>()`: Drizzle fa
 * `JSON.stringify`/`JSON.parse` i el tipus viatja entre capes. El tipus SQL
 * continua sent `TEXT`, així que la migració només normalitza les dades
 * existents (`0013_json_columns`). La forma es valida en llegir-la amb els
 * esquemes de `@territoriadf/contracts` (vegeu `utils/jsonColumns.ts`).
 */

export const adfs = sqliteTable("adfs", {
  id: integer("id").primaryKey(), // Número d'ADF
  nom: text("nom").notNull(),
  osm_relations: text("osm_relations", { mode: "json" }).$type<string[]>().notNull(),
  bbox: text("bbox", { mode: "json" }).$type<AdfBbox>(),
  center: text("center", { mode: "json" }).$type<AdfCenter>(),
  boundary_geojson: text("boundary_geojson", { mode: "json" }).$type<AdfBoundaryFeature>(),
  tracking_shared: integer("tracking_shared", { mode: "boolean" }).default(false),
  created_at: text("created_at").default(sql`CURRENT_TIMESTAMP`),
});

export const hidrants = sqliteTable(
  "hidrants",
  {
    id: text("id").primaryKey(),
    osm_id: integer("osm_id"),
    osm_version: integer("osm_version"),
    // Els hidrants són dades d'OSM: si s'esborra una ADF no s'han de perdre.
    adf_id: integer("adf_id").references(() => adfs.id, { onDelete: "set null" }),
    municipi: text("municipi"), // Mantinguem el nom del municipi per info visual
    lat: real("lat").notNull(),
    lon: real("lon").notNull(),
    osm_tags: text("osm_tags", { mode: "json" }).$type<HidrantOsmTags>().default({}),
    // Informació de servei de l'hidrant (observacions, accessos, claus...). No és
    // d'OSM, però tampoc no és privada d'una ADF: qualsevol usuari autenticat de
    // qualsevol ADF la pot llegir (ADR 0005). Les respostes anònimes no la porten.
    service_tags: text("service_tags", { mode: "json" }).$type<HidrantServiceTags>().default({}),
    // Reservat per a dades que només ha de veure l'ADF propietària (ADR 0005).
    // Avui l'API no l'exposa ni l'escriu: la migració 0012 va buidar-lo després
    // de copiar el contingut antic a `service_tags`.
    private_tags: text("private_tags", { mode: "json" })
      .$type<Record<string, unknown>>()
      .default({}),
    // `NOT NULL` perquè `null` no és un estat vàlid: les consultes amb `NOT IN`
    // i `!=` descarten les files NULL en silenci i l'hidrant desapareixeria del
    // mapa, del panell OSM i del push sense cap manera d'arreglar-lo.
    sync_status: text("sync_status", { enum: [...SYNC_STATUSES] })
      .notNull()
      .default("SYNCED"),
    sync_error: text("sync_error", { mode: "json" }).$type<HidrantSyncError>(),
    synced_at: text("synced_at"), // ISO: timestamp de l'última pujada exitosa a OSM
    remote_lat: real("remote_lat"), // Latitud de la versió remota d'OSM (per al diff)
    remote_lon: real("remote_lon"), // Longitud de la versió remota d'OSM (per al diff)
    remote_osm_tags: text("remote_osm_tags", { mode: "json" }).$type<HidrantOsmTags>(),
    created_at: text("created_at").default(sql`CURRENT_TIMESTAMP`),
    updated_at: text("updated_at").default(sql`CURRENT_TIMESTAMP`),
  },
  (t) => ({
    adfIdx: index("idx_hidrants_adf").on(t.adf_id),
    osmIdIdx: index("idx_hidrants_osm_id").on(t.osm_id),
    syncStatusIdx: index("idx_hidrants_sync_status").on(t.sync_status),
  }),
);

export const users = sqliteTable(
  "users",
  {
    id: text("id").primaryKey(),
    username: text("username").notNull(),
    password_hash: text("password_hash").notNull(),
    // Versió del token: s'incrementa a cada canvi de contrasenya i invalida
    // totes les cookies JWT anteriors (el JWT només porta l'id + aquesta versió).
    token_version: integer("token_version").notNull().default(0),
    // L'usuari sobreviu a la seva ADF (queda sense abast fins que se n'hi assigni una).
    adf_id: integer("adf_id").references(() => adfs.id, { onDelete: "set null" }),
    role: text("role", { enum: ["admin", "coordinador", "voluntari"] }).default("voluntari"),
    created_at: text("created_at").default(sql`CURRENT_TIMESTAMP`),
  },
  (t) => ({
    usernameIdx: index("idx_users_username").on(t.username),
    adfIdx: index("idx_users_adf").on(t.adf_id),
    unq: unique().on(t.username),
  }),
);

/** Enllaços d'accés d'un sol ús (/acces/<token>): només es desa el hash del token. */
export const accessTokens = sqliteTable(
  "access_tokens",
  {
    id: text("id").primaryKey(), // UUID
    // Enllaç d'un sol ús d'un usuari: sense l'usuari no té cap sentit.
    user_id: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    code_hash: text("code_hash").notNull(), // SHA-256 del token
    expires_at: text("expires_at").notNull(), // ISO
    used_at: text("used_at"), // ISO un cop consumit
    created_at: text("created_at").default(sql`CURRENT_TIMESTAMP`),
  },
  (t) => ({
    codeUnq: unique().on(t.code_hash), // un sol ús
    userIdIdx: index("idx_access_tokens_user_id").on(t.user_id),
  }),
);

export const mqttUsers = sqliteTable(
  "mqtt_users",
  {
    id: text("id").primaryKey(),
    // La identitat MQTT d'un usuari esborrat no serveix per a res.
    user_id: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    mqtt_username: text("mqtt_username").notNull(),
    mqtt_password_enc: text("mqtt_password_enc"),
    enabled: integer("enabled", { mode: "boolean" }).default(false),
    created_at: text("created_at").default(sql`CURRENT_TIMESTAMP`),
  },
  (t) => ({
    userIdIdx: index("idx_mqtt_users_user_id").on(t.user_id),
    mqttUsernameUnq: unique().on(t.mqtt_username),
  }),
);

export const incidencies = sqliteTable(
  "incidencies",
  {
    id: text("id").primaryKey(), // UUID
    titol: text("titol").notNull(),
    tipus: text("tipus").notNull(),
    estat: text("estat", { enum: ["OBERT", "EN_PROGRES", "RESOLT", "TANCAT"] }).default("OBERT"),
    prioritat: text("prioritat", { enum: ["BAIXA", "MITJANA", "ALTA"] }).default("MITJANA"),
    // Les incidències són historial: es conserven encara que desaparegui l'ADF.
    adf_id: integer("adf_id").references(() => adfs.id, { onDelete: "set null" }),
    lat: real("lat").notNull(),
    lon: real("lon").notNull(),
    precisio: text("precisio", { enum: ["DESCONEGUDA", "MUNICIPI", "AREA", "EXACTA"] }).default(
      "DESCONEGUDA",
    ),
    visibilitat: text("visibilitat", { enum: ["PUBLICA", "TOTES_ADFS", "ADF_PRIVADA"] }).default(
      "ADF_PRIVADA",
    ),
    creat_at: text("creat_at").default(sql`CURRENT_TIMESTAMP`),
    actualitzat_at: text("actualitzat_at").default(sql`CURRENT_TIMESTAMP`),
  },
  (t) => ({
    adfIdx: index("idx_incidencies_adf").on(t.adf_id),
    estatIdx: index("idx_incidencies_estat").on(t.estat),
  }),
);

export const incidencia_events = sqliteTable(
  "incidencia_events",
  {
    id: text("id").primaryKey(), // UUID
    // Els esdeveniments són fills propis de la incidència; l'autor és historial.
    incidencia_id: text("incidencia_id")
      .notNull()
      .references(() => incidencies.id, { onDelete: "cascade" }),
    usuari_id: text("usuari_id").references(() => users.id, { onDelete: "set null" }),
    tipus_event: text("tipus_event").notNull(),
    dades: text("dades", { mode: "json" }).$type<IncidenciaEventDades>().default({}),
    creat_at: text("creat_at").default(sql`CURRENT_TIMESTAMP`),
  },
  (t) => ({
    incidenciaIdx: index("idx_events_incidencia").on(t.incidencia_id),
  }),
);

export const telegramBots = sqliteTable(
  "telegram_bots",
  {
    id: text("id").primaryKey(), // UUID
    // La configuració del bot és regenerable: cau amb la seva ADF.
    adf_id: integer("adf_id")
      .notNull()
      .references(() => adfs.id, { onDelete: "cascade" }),
    bot_id: integer("bot_id").notNull(),
    bot_username: text("bot_username").notNull(),
    bot_name: text("bot_name"),
    token_enc: text("token_enc").notNull(), // xifrat (aes-256-gcm)
    webhook_secret: text("webhook_secret").notNull(),
    chat_id: integer("chat_id"),
    group_name: text("group_name"), // Nom del grup vinculat (nom del bot dins el grup)
    estat: text("estat", {
      enum: ["NO_CONFIGURAT", "BOT_CONFIGURAT", "GRUP_PENDENT", "CONFIGURAT", "DESACTIVAT"],
    }).default("NO_CONFIGURAT"),
    created_at: text("created_at").default(sql`CURRENT_TIMESTAMP`),
    updated_at: text("updated_at").default(sql`CURRENT_TIMESTAMP`),
  },
  (t) => ({
    adfUnq: unique().on(t.adf_id), // una ADF = un bot actiu
    botUnq: unique().on(t.bot_id), // un bot = una ADF
    chatUnq: unique().on(t.chat_id), // un grup = una ADF
  }),
);

export const telegramLinks = sqliteTable(
  "telegram_links",
  {
    id: text("id").primaryKey(), // UUID
    telegram_bot_id: text("telegram_bot_id")
      .notNull()
      .references(() => telegramBots.id, { onDelete: "cascade" }),
    code_hash: text("code_hash").notNull(), // SHA-256 del codi de vinculació
    expires_at: text("expires_at").notNull(), // ISO
    used_at: text("used_at"), // ISO un cop consumit
    created_at: text("created_at").default(sql`CURRENT_TIMESTAMP`),
  },
  (t) => ({
    codeUnq: unique().on(t.code_hash), // un sol ús
  }),
);

// --- Monitoratge intern ---
//
// El monitoratge viu a la BD del backend perquè ha de compartir el domini de
// fallada amb allò que mira (ADR 0018). Cap taula no desa mai el cos d'una
// petició ni una contrasenya; vegeu `docs/ARCHITECTURE.md` §2.4 per a les
// retencions. L'accés només passa pel `monitoringRepository`.

/** Un error agrupat pel fingerprint: `code` + mètode + plantilla de ruta. */
export const monitoringIssues = sqliteTable(
  "monitoring_issues",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    // `top_frame` només entra al fingerprint quan el codi és `INTERNAL_ERROR`:
    // amb `code|mètode|ruta` sol, dos errors diferents serien una fila.
    fingerprint: text("fingerprint").notNull(),
    // Qui ha llançat l'error: el backend o el navegador (`/api/client-errors`).
    // És el que permet filtrar-los i donar-los una regla d'alerta pròpia.
    origin: text("origin", { enum: [...MONITORING_ISSUE_ORIGINS] })
      .notNull()
      .default("server"),
    code: text("code").notNull(),
    method: text("method").notNull(),
    route: text("route").notNull(),
    message: text("message"), // truncat a 500 caràcters
    top_frame: text("top_frame"), // primer marc fora de `node_modules`
    count: integer("count").notNull().default(0),
    first_seen: text("first_seen").notNull(),
    last_seen: text("last_seen").notNull(),
    status: text("status", { enum: [...MONITORING_ISSUE_STATUSES] })
      .notNull()
      .default("open"),
    resolved_at: text("resolved_at"),
    resolved_by: text("resolved_by"), // id d'usuari (l'admin global), nullable
    // Reobertura automàtica (ADR 0026): només `resolved` torna a `open`. Qui
    // ignora es queda una foto del comptador (`dismissed_count`) perquè el panell
    // pugui dir quantes ocurrències han arribat després.
    reopened_at: text("reopened_at"),
    reopen_count: integer("reopen_count").notNull().default(0),
    dismissed_count: integer("dismissed_count").notNull().default(0),
    // Últim avís de Telegram d'aquest fingerprint: és a la BD perquè el
    // cooldown sobrevisqui un reinici.
    last_alert_at: text("last_alert_at"),
  },
  (t) => ({
    fingerprintUnq: unique().on(t.fingerprint),
    lastSeenIdx: index("idx_monitoring_issues_last_seen").on(t.last_seen),
    // El panell filtra per estat i ordena per `last_seen` (ADR 0025, M-08).
    statusLastSeenIdx: index("idx_monitoring_issues_status_last_seen").on(t.status, t.last_seen),
  }),
);

/** Una ocurrència completa d'un error agrupat (retenció: 30 dies). */
export const monitoringEvents = sqliteTable(
  "monitoring_events",
  {
    id: text("id").primaryKey(), // UUID
    issue_id: integer("issue_id")
      .notNull()
      .references(() => monitoringIssues.id, { onDelete: "cascade" }),
    at: text("at").notNull(),
    request_id: text("request_id"),
    user_id: text("user_id"), // nullable: l'error pot venir d'una petició anònima
    status_code: integer("status_code").notNull(),
    stack: text("stack"), // truncat a ~20 marcs
    context: text("context", { mode: "json" }).$type<MonitoringEventContext>().default({}),
  },
  (t) => ({
    issueAtIdx: index("idx_monitoring_events_issue_at").on(t.issue_id, t.at),
    atIdx: index("idx_monitoring_events_at").on(t.at),
  }),
);

/**
 * Qui ha entrat i amb quin resultat (retenció: 90 dies, ADR 0019). Sense `id` a propòsit:
 * és un registre d'append, ningú no l'actualitza per fila; el resultat del fre
 * de força bruta també es desa i no es reescriu.
 */
export const accessEvents = sqliteTable(
  "access_events",
  {
    at: text("at").notNull(),
    kind: text("kind", { enum: [...ACCESS_EVENT_KINDS] }).notNull(),
    result: text("result", { enum: [...ACCESS_EVENT_RESULTS] }).notNull(),
    user_id: text("user_id"), // nullable: un login fallit pot ser d'un usuari inexistent
    username: text("username"), // tal com s'ha escrit; mai la contrasenya
    ip: text("ip"),
    user_agent: text("user_agent"), // truncat a 200 caràcters
    request_id: text("request_id"),
  },
  (t) => ({
    atIdx: index("idx_access_events_at").on(t.at),
    userAtIdx: index("idx_access_events_user_at").on(t.user_id, t.at),
    // El resum compta per resultat en una finestra de temps (ADR 0025, M-08).
    resultAtIdx: index("idx_access_events_result_at").on(t.result, t.at),
  }),
);

/** Resum diari per petició (retenció: 400 dies). */
export const requestStats = sqliteTable(
  "request_stats",
  {
    day: text("day").notNull(), // YYYY-MM-DD en hora local d'Europa/Madrid
    method: text("method").notNull(),
    route: text("route").notNull(), // plantilla; els 404 van a <unmatched>
    count: integer("count").notNull().default(0),
    errors: integer("errors").notNull().default(0), // >= 500
    total_ms: integer("total_ms").notNull().default(0),
    max_ms: integer("max_ms").notNull().default(0),
    slow_count: integer("slow_count").notNull().default(0), // > 1 s
    // Quatre buckets acumulats: donen el p95 amb un error màxim de mig bucket
    // sense desar cap petició.
    ms_le_50: integer("ms_le_50").notNull().default(0),
    ms_le_100: integer("ms_le_100").notNull().default(0),
    ms_le_300: integer("ms_le_300").notNull().default(0),
    ms_le_1000: integer("ms_le_1000").notNull().default(0),
  },
  (t) => ({
    dayIdx: index("idx_request_stats_day").on(t.day),
    pk: primaryKey({ columns: [t.day, t.method, t.route] }),
  }),
);

/** Peticions d'un usuari en un dia (retenció: 400 dies). */
export const userActivityDaily = sqliteTable(
  "user_activity_daily",
  {
    day: text("day").notNull(),
    user_id: text("user_id").notNull(),
    requests: integer("requests").notNull().default(0),
    last_at: text("last_at"),
  },
  (t) => ({
    pk: primaryKey({ columns: [t.day, t.user_id] }),
  }),
);

/**
 * Estat del propi monitor: fa idempotents el temporitzador de 60 s, la retenció
 * i el digest d'un reinici. No és una taula de configuració: els llindars són
 * constants del codi.
 */
export const monitoringMeta = sqliteTable("monitoring_meta", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
});

// --- Auditoria de les accions (ADR 0022) ---
//
// Qui ha canviat què, amb un resum curt i sense cossos, contrasenyes ni tokens.
// És historial: `actor_id` i `adf_id` no tenen clau forana a posta, perquè
// esborrar un usuari o una ADF no ha de fer desaparèixer la fila que explica
// qui va fer què (la retenció és de 400 dies, com els resums del monitoratge).
export const auditLog = sqliteTable(
  "audit_log",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    at: text("at").notNull(), // ISO
    actor_id: text("actor_id").notNull(),
    // Rol/ADF simulats amb «veure com»: avui és el mateix actor, però el camp
    // queda perquè una impersonació real no s'hagi de migrar.
    effective_actor_id: text("effective_actor_id"),
    action: text("action").notNull(), // `hidrant.create`, `usuari.role`…
    entity: text("entity", {
      enum: ["hidrant", "incidencia", "usuari", "adf", "telegram_bot"],
    }).notNull(),
    entity_id: text("entity_id"),
    adf_id: integer("adf_id"),
    summary: text("summary").notNull(), // truncat a 500 caràcters
  },
  (t) => ({
    atIdx: index("idx_audit_log_at").on(t.at),
    entityIdx: index("idx_audit_log_entity_entity_id").on(t.entity, t.entity_id),
    adfAtIdx: index("idx_audit_log_adf_at").on(t.adf_id, t.at),
  }),
);
