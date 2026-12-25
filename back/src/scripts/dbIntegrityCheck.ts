import { randomUUID } from "node:crypto";
import { SYNC_JOB_KINDS, SYNC_JOB_STATUSES, SYNC_STATUSES } from "@territoriadf/contracts/sync";
import {
  ACCESS_EVENT_KINDS,
  ACCESS_EVENT_RESULTS,
  MONITORING_ISSUE_ORIGINS,
  MONITORING_ISSUE_STATUSES,
} from "@territoriadf/contracts/monitoring";
import {
  AGENDA_REMINDER_MAX_MINUTES,
  AGENDA_TIPUS,
  AGENDA_VISIBILITATS,
} from "@territoriadf/contracts/agenda";
import { AUDIT_ENTITIES } from "@territoriadf/contracts/audit";
import { sqlite } from "../db/index.js";
import { foreignKeyViolations } from "../db/pragmas.js";
import { logger } from "../utils/logger.js";

/**
 * Comprovació d'integritat referencial.
 *
 * 1. Dins d'una transacció que sempre es desfà, prova el DDL real de la BD:
 *    que `foreign_keys` rebutja una clau forana inexistent i que les accions
 *    ON DELETE de l'esquema (cascade / set null) s'apliquen en esborrar.
 * 2. `PRAGMA foreign_key_check` llista les files que referencien un pare
 *    inexistent (herència d'abans d'activar el pragma). No esborra res: la
 *    neteja és una decisió de qui administra.
 *
 * Requereix les migracions aplicades (`npm run db:migrate`). Surt amb codi 1 si
 * alguna comprovació falla, així que serveix de porta a CI i a pre-desplegament.
 */

const log = logger.child({ module: "db", operation: "check" });

type Check = { name: string; ok: boolean; detail: string };
const checks: Check[] = [];
const check = (name: string, ok: boolean, detail = ""): void => {
  checks.push({ name, ok, detail });
};

function errorCode(error: unknown): string {
  if (typeof error === "object" && error !== null && "code" in error) {
    return String(error.code);
  }
  return "cap error";
}

if (!sqlite.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'hidrants'").get()) {
  log.error("La BD no té l'esquema aplicat: executa `npm run db:migrate` abans de `db:check`");
  sqlite.close();
  process.exit(1);
}

// Tot el que escriu va dins la transacció: si `foreign_keys` estigués
// desactivat, la inserció òrfena passaria, però el ROLLBACK la desfà igualment.
sqlite.exec("BEGIN");
try {
  const orphanInsert = (() => {
    try {
      sqlite
        .prepare("INSERT INTO hidrants (id, adf_id, lat, lon) VALUES (?, 999999, 41.6, 1.5)")
        .run(`check-${randomUUID()}`);
      return "inserció acceptada";
    } catch (error) {
      return errorCode(error);
    }
  })();
  check("FK inexistent rebutjada", orphanInsert === "SQLITE_CONSTRAINT_FOREIGNKEY", orphanInsert);

  const userId = randomUUID();
  const incidenciaId = randomUUID();
  sqlite
    .prepare("INSERT INTO users (id, username, password_hash) VALUES (?, ?, 'x')")
    .run(userId, `check-${userId}`);
  sqlite
    .prepare("INSERT INTO mqtt_users (id, user_id, mqtt_username) VALUES (?, ?, ?)")
    .run(randomUUID(), userId, `check-${userId}`);
  sqlite
    .prepare("INSERT INTO incidencies (id, titol, tipus, lat, lon) VALUES (?, 'check', 'check', 41.6, 1.5)")
    .run(incidenciaId);
  sqlite
    .prepare(
      "INSERT INTO incidencia_events (id, incidencia_id, usuari_id, tipus_event) VALUES (?, ?, ?, 'check')",
    )
    .run(randomUUID(), incidenciaId, userId);

  sqlite.prepare("DELETE FROM users WHERE id = ?").run(userId);

  const mqtt = sqlite
    .prepare("SELECT count(*) AS c FROM mqtt_users WHERE user_id = ?")
    .get(userId) as { c: number };
  check("ON DELETE CASCADE esborra els fills", mqtt.c === 0, `${mqtt.c} files a mqtt_users`);

  const event = sqlite
    .prepare("SELECT usuari_id FROM incidencia_events WHERE incidencia_id = ?")
    .get(incidenciaId) as { usuari_id: string | null };
  check("ON DELETE SET NULL conserva l'historial", event.usuari_id === null, `usuari_id = ${String(event.usuari_id)}`);
} finally {
  sqlite.exec("ROLLBACK");
}

const pragma = sqlite.pragma("foreign_keys", { simple: true });
check("PRAGMA foreign_keys actiu", pragma === 1, `foreign_keys = ${String(pragma)}`);

const violations = foreignKeyViolations(sqlite);
const perTable = new Map<string, number>();
for (const v of violations) {
  const key = `${v.table} → ${v.parent}`;
  perTable.set(key, (perTable.get(key) ?? 0) + 1);
}
check(
  "Cap fila òrfena",
  violations.length === 0,
  violations.length === 0
    ? "foreign_key_check net"
    : [...perTable].map(([key, count]) => `${key}: ${count}`).join(", "),
);

/**
 * Columnes JSON.
 *
 * Drizzle les llegeix amb `mode: "json"`, o sigui que fa `JSON.parse` de cada
 * fila: un text trencat fa fallar la consulta sencera. Aquesta comprovació és
 * la porta que ha de quedar neta ABANS i DESPRÉS de la migració que va canviar
 * el mode de lectura: primer es reporta el que no encaixa, després es corregeix
 * (migració `0013_json_columns`) i al final no n'ha de quedar res.
 *
 * La forma també importa: `{}` és JSON vàlid però no és una llista.
 */
const jsonColumns: Array<{
  table: string;
  column: string;
  expected?: "object" | "array";
}> = [
  { table: "adfs", column: "osm_relations", expected: "array" },
  { table: "adfs", column: "bbox", expected: "array" },
  { table: "adfs", column: "center", expected: "array" },
  { table: "adfs", column: "boundary_geojson", expected: "object" },
  { table: "hidrants", column: "osm_tags", expected: "object" },
  { table: "hidrants", column: "service_tags", expected: "object" },
  { table: "hidrants", column: "private_tags", expected: "object" },
  { table: "hidrants", column: "sync_error" },
  { table: "hidrants", column: "remote_osm_tags", expected: "object" },
  { table: "incidencia_events", column: "dades", expected: "object" },
  { table: "audit_log", column: "details", expected: "object" },
];

/**
 * Columnes d'una taula. `db:check` també s'ha de poder executar ABANS de la
 * migració que afegeix una columna nova: si encara no hi és, no hi ha res a
 * validar i la comprovació no ha de fallar per un error de SQL.
 */
const tableColumns = new Map<string, Set<string>>();
function columnsOf(table: string): Set<string> {
  const cached = tableColumns.get(table);
  if (cached) {
    return cached;
  }
  const rows = sqlite.prepare(`PRAGMA table_info("${table}")`).all() as { name: string }[];
  const columns = new Set(rows.map((row) => row.name));
  tableColumns.set(table, columns);
  return columns;
}

for (const { table, column, expected } of jsonColumns) {
  if (!columnsOf(table).has(column)) {
    check(`JSON vàlid a ${table}.${column}`, true, "columna pendent de migrar");
    continue;
  }

  const broken = sqlite
    .prepare(`SELECT count(*) AS c FROM "${table}" WHERE "${column}" IS NOT NULL AND NOT json_valid("${column}")`)
    .get() as { c: number };
  check(
    `JSON vàlid a ${table}.${column}`,
    broken.c === 0,
    broken.c === 0 ? "json_valid net" : `${broken.c} files amb JSON trencat`,
  );

  if (expected) {
    const wrongShape = sqlite
      .prepare(
        `SELECT count(*) AS c FROM "${table}" WHERE "${column}" IS NOT NULL AND json_valid("${column}") AND json_type("${column}") <> ?`,
      )
      .get(expected) as { c: number };
    check(
      `Forma ${expected} a ${table}.${column}`,
      wrongShape.c === 0,
      wrongShape.c === 0 ? "cap fila amb una altra forma" : `${wrongShape.c} files amb una altra forma`,
    );
  }
}

const badSyncError = sqlite
  .prepare(
    `SELECT count(*) AS c FROM hidrants
     WHERE sync_error IS NOT NULL AND json_valid(sync_error)
       AND (
         json_type(sync_error) <> 'object'
         OR json_extract(sync_error, '$.kind') IS NULL
         OR json_extract(sync_error, '$.kind') NOT IN ('conflict', 'review', 'error')
         -- Forma de cada variant: review porta issues i error un message.
         OR (json_extract(sync_error, '$.kind') = 'review'
             AND json_type(json_extract(sync_error, '$.issues')) IS NOT 'array')
         OR (json_extract(sync_error, '$.kind') = 'error'
             AND json_type(json_extract(sync_error, '$.message')) IS NOT 'text')
       )`,
  )
  .get() as { c: number };
check(
  "sync_error amb `kind` vàlid",
  badSyncError.c === 0,
  badSyncError.c === 0 ? "unió discriminada correcta" : `${badSyncError.c} files fora de la unió`,
);

/**
 * Claus `CHECK` (migracions `0020_check_constraints` i `0024`, la dels jobs).
 *
 * La migració reconstrueix cada taula (CREATE + còpia + DROP + RENAME): si una
 * fila antiga incompleix una regla, la còpia falla i la migració queda a
 * mitges. Aquesta porta compta abans què cal netejar. Les llistes surten de les
 * constants del contracte, com a l'esquema.
 */
const quoted = (values: readonly string[]) => values.map((value) => `'${value}'`).join(", ");

const checkRules: Array<{ table: string; columns: string; where: string }> = [
  { table: "hidrants", columns: "sync_status", where: `sync_status NOT IN (${quoted(SYNC_STATUSES)})` },
  {
    table: "hidrants",
    columns: "lat, lon",
    where: "lat NOT BETWEEN -90 AND 90 OR lon NOT BETWEEN -180 AND 180",
  },
  { table: "users", columns: "role", where: "role NOT IN ('admin', 'coordinador', 'voluntari')" },
  { table: "users", columns: "token_version", where: "token_version < 0" },
  {
    table: "incidencies",
    columns: "estat, prioritat, precisio, visibilitat",
    where: `estat NOT IN ('CREAT', 'EN_PROGRES', 'RESOLT', 'TANCAT')
       OR prioritat NOT IN ('BAIXA', 'MITJANA', 'ALTA')
       OR precisio NOT IN ('DESCONEGUDA', 'MUNICIPI', 'AREA', 'EXACTA')
       OR visibilitat NOT IN ('PUBLICA', 'TOTES_ADFS', 'ADF_PRIVADA')
       OR lat NOT BETWEEN -90 AND 90 OR lon NOT BETWEEN -180 AND 180`,
  },
  {
    table: "telegram_bots",
    columns: "estat",
    where:
      "estat NOT IN ('NO_CONFIGURAT', 'BOT_CONFIGURAT', 'GRUP_PENDENT', 'CONFIGURAT', 'DESACTIVAT')",
  },
  {
    table: "monitoring_issues",
    columns: "status, origin, counters",
    where: `status NOT IN (${quoted(MONITORING_ISSUE_STATUSES)})
       OR origin NOT IN (${quoted(MONITORING_ISSUE_ORIGINS)})
       OR count < 0 OR reopen_count < 0 OR dismissed_count < 0`,
  },
  {
    table: "monitoring_events",
    columns: "status_code",
    // `0` són els errors del navegador, que no tenen resposta HTTP.
    where: "status_code <> 0 AND status_code NOT BETWEEN 100 AND 599",
  },
  {
    table: "access_events",
    columns: "kind, result",
    where: `kind NOT IN (${quoted(ACCESS_EVENT_KINDS)}) OR result NOT IN (${quoted(ACCESS_EVENT_RESULTS)})`,
  },
  {
    table: "audit_log",
    columns: "entity",
    where: `entity NOT IN (${quoted(AUDIT_ENTITIES)})`,
  },
  {
    table: "agenda_events",
    columns: "tipus, visibilitat, federation_id, tot_el_dia, fi, recordatori_minuts",
    where: `tipus NOT IN (${quoted(AGENDA_TIPUS)})
       OR visibilitat NOT IN (${quoted(AGENDA_VISIBILITATS)})
       OR (visibilitat = 'FEDERACIO' AND (federation_id IS NULL OR NOT EXISTS (
         SELECT 1 FROM federations WHERE federations.id = agenda_events.federation_id
       )))
       OR (visibilitat <> 'FEDERACIO' AND federation_id IS NOT NULL)
       OR tot_el_dia NOT IN (0, 1) OR fi < inici
       OR (recordatori_minuts IS NOT NULL AND (recordatori_minuts < 1 OR recordatori_minuts > ${AGENDA_REMINDER_MAX_MINUTES}))`,
  },
  {
    table: "agenda_tasks",
    columns: "feta, data",
    where: `feta NOT IN (0, 1)
       OR (data IS NOT NULL AND data NOT GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]')`,
  },
  {
    table: "jobs",
    columns: "kind, status",
    where: `kind NOT IN (${quoted(SYNC_JOB_KINDS)}) OR status NOT IN (${quoted(SYNC_JOB_STATUSES)})`,
  },
  {
    table: "federation_members",
    columns: "role",
    where: "role NOT IN ('federacio')",
  },
  {
    table: "federation_announcements",
    columns: "titol, cos",
    where: `length(trim(titol)) = 0 OR length(trim(cos)) = 0
       OR (all_adfs = 1 AND EXISTS (
         SELECT 1 FROM federation_announcement_adfs
         WHERE federation_announcement_adfs.announcement_id = federation_announcements.id
       ))
       OR (all_adfs = 0 AND NOT EXISTS (
         SELECT 1 FROM federation_announcement_adfs
         WHERE federation_announcement_adfs.announcement_id = federation_announcements.id
       ))`,
  },
  {
    table: "federation_announcement_adfs",
    columns: "announcement_id, adf_id",
    where: `NOT EXISTS (
         SELECT 1 FROM federation_announcements
         JOIN adfs ON adfs.id = federation_announcement_adfs.adf_id
         WHERE federation_announcements.id = federation_announcement_adfs.announcement_id
           AND adfs.federation_id = federation_announcements.federation_id
       )`,
  },
];

for (const rule of checkRules) {
  const columns = columnsOf(rule.table);
  const ruleColumns = rule.columns.split(", ");
  if (columns.size === 0 || !ruleColumns.every((column) => columns.has(column))) {
    check(`CHECK a ${rule.table}.${rule.columns}`, true, "columnes pendents de migrar");
    continue;
  }
  const bad = sqlite
    .prepare(`SELECT count(*) AS c FROM "${rule.table}" WHERE ${rule.where}`)
    .get() as { c: number };
  check(
    `CHECK a ${rule.table}.${rule.columns}`,
    bad.c === 0,
    bad.c === 0 ? "cap fila fora de regla" : `${bad.c} files fora de regla`,
  );
}

let failed = 0;
for (const result of checks) {
  if (result.ok) {
    log.info({ detail: result.detail }, `✅ ${result.name}`);
  } else {
    failed++;
    log.error({ detail: result.detail }, `❌ ${result.name}`);
  }
}

sqlite.close();
log.info(
  { checks: checks.length, failed },
  failed === 0 ? "✅ Integritat referencial OK" : "❌ Revisa les comprovacions fallides",
);
process.exitCode = failed === 0 ? 0 : 1;
