// Digest diari (i resum setmanal dels dilluns) i la mida de la BD.
import fs from "node:fs";
import path from "node:path";

import { HidrantsRepository } from "../../db/repositories/hidrantsRepository.js";
import { MonitoringRepository } from "../../db/repositories/monitoringRepository.js";
import { telegramConfigured } from "../../utils/telegram.js";
import { defaultDeps, type ServiceDeps } from "../deps.js";
import { panelUrl } from "../monitoring.js";
import { mqttService } from "../mqtt.js";
import { p95FromBuckets } from "../requestWindow.js";
import { log } from "./alerts.js";
import {
  DATE_FORMAT,
  WEEKDAY_FORMAT,
  dayOf,
  daysBefore,
  escapeHtml,
  intText,
  isoAgo,
  minutesOfDay,
  rateText,
} from "./text.js";

/** Hora local a partir de la qual surt el digest (mitja hora després del host). */
export const DIGEST_MINUTE_OF_DAY = 9 * 60 + 30;

/** Mida de la BD (i del WAL) per al digest: el creixement que es paga. */
export function databaseBytes(): number | null {
  const pathToDb =
    process.env.DB_PATH ?? path.resolve(import.meta.dirname, "../../data/territoriadf.db");
  try {
    let total = fs.statSync(pathToDb).size;
    try {
      total += fs.statSync(`${pathToDb}-wal`).size;
    } catch {
      // Sense WAL o amb el fitxer tancat: només compta el .db.
    }
    return total;
  } catch {
    return null;
  }
}

/**
 * Desar la mida d'avui a `monitoring_meta` (`db_size:<day>`). El digest la
 * compara amb la d'ahir: un creixement del 20 % en un dia és el senyal.
 */
export function recordDatabaseSize(deps: ServiceDeps = defaultDeps): void {
  const bytes = databaseBytes();
  if (bytes === null) {
    return;
  }
  MonitoringRepository.setMeta(`db_size:${dayOf(deps.clock.nowIso())}`, String(bytes));
}

function bytesText(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(1).replace(".", ",")} MB`;
}

function osmCounts(): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const row of HidrantsRepository.syncStatusCounts()) {
    counts[row.status] = row.total;
  }
  return counts;
}

function sumDays(from: string, to: string): { requests: number; errors: number } {
  let requests = 0;
  let errors = 0;
  for (const row of MonitoringRepository.statsByDay(from, to)) {
    requests += row.count;
    errors += row.errors;
  }
  return { requests, errors };
}

/**
 * Text del digest diari. Els dilluns porta a més el resum setmanal dins del
 * mateix missatge: un sol enviament, un sol so (cap) i cap cursa entre dos.
 */
export function digestText(now: string): string {
  const today = dayOf(now);
  const yesterday = daysBefore(today, 1);
  const day = MonitoringRepository.statsByDay(yesterday, yesterday)[0] ?? null;
  const requests = day?.count ?? 0;
  const errors = day?.errors ?? 0;
  const slow = day?.slow ?? 0;
  // El p95 és el del panell: només rutes de lectura, sense `<unmatched>` ni `<other>`.
  const reading = MonitoringRepository.readingStats(yesterday, yesterday);
  const p95 = p95FromBuckets(
    [reading.ms_le_50, reading.ms_le_100, reading.ms_le_300, reading.ms_le_1000],
    reading.count,
  );
  const top = MonitoringRepository.statsByRoute(yesterday, yesterday).slice(0, 3);
  const from24h = isoAgo(now, 24 * 60 * 60_000);
  const ok = MonitoringRepository.countAccess({ from: from24h, result: "ok" });
  const fail = MonitoringRepository.countAccess({ from: from24h, result: "fail" });
  const blocked = MonitoringRepository.countAccess({ from: from24h, result: "blocked" });
  const newIssues = MonitoringRepository.issuesSince(`${yesterday}T00:00:00.000Z`).total;
  const resolved = MonitoringRepository.countIssuesResolvedSince(`${yesterday}T00:00:00.000Z`);
  const openIssues = MonitoringRepository.countIssues("open");
  // Els ignorats que han rebut ocurrències no surten a «nous» (no canvien
  // d'estat), però callar-los deixaria una regressió amagada (ADR 0026).
  const ignoredNews = MonitoringRepository.countIgnoredWithNews();
  const osm = osmCounts();
  const staleErrors = HidrantsRepository.countSyncStatusOlderThan("ERROR", from24h);
  const dbBytes = databaseBytes();
  const dbYesterday = MonitoringRepository.getMeta(`db_size:${yesterday}`);
  const growth =
    dbBytes !== null && dbYesterday !== null && Number(dbYesterday) > 0
      ? ((dbBytes - Number(dbYesterday)) / Number(dbYesterday)) * 100
      : null;
  const lastTick = MonitoringRepository.getMeta("last_tick_at");

  const lines = [
    `📊 <b>Digest del monitoratge</b> · ${DATE_FORMAT.format(new Date(now))}`,
    day === null
      ? "Ahir: sense dades de peticions (cap fila a request_stats)"
      : `Ahir: ${intText(requests)} peticions, ${intText(errors)} errors 5xx (${rateText(
          requests > 0 ? (errors * 1_000) / requests : 0,
        )}), p95 ${p95 === null ? "—" : `${p95} ms`}, ${intText(slow)} lentes`,
    top.length > 0
      ? `Top rutes: ${top
          .map(
            (row) => `${escapeHtml(row.method)} ${escapeHtml(row.route)} (${intText(row.count)})`,
          )
          .join(" · ")}`
      : "Top rutes: sense dades",
    `Accessos 24 h: ${intText(ok)} ok, ${intText(fail)} fallits, ${intText(blocked)} bloquejats`,
    `Errors: ${intText(newIssues)} nous, ${intText(resolved)} resolts · ${intText(openIssues)} oberts${ignoredNews > 0 ? ` · ${intText(ignoredNews)} nous en ignorats` : ""}`,
    `OSM: ${intText(osm.PENDING_CREATE ?? 0)} per crear, ${intText(osm.PENDING_UPDATE ?? 0)} per actualitzar, ${intText(osm.PENDING_DELETE ?? 0)} per esborrar, ${intText(osm.ERROR ?? 0)} en error (${intText(staleErrors)} fa > 24 h), ${intText(osm.CONFLICT ?? 0)} conflictes`,
    `MQTT: ${mqttService.isAvailable() ? "connectat" : "desconnectat"} · ${intText(mqttService.getPositions().size)} usuaris amb posició`,
    dbBytes === null
      ? "BD: mida no disponible"
      : `BD: ${bytesText(dbBytes)}${growth === null ? "" : ` (${growth >= 0 ? "+" : ""}${growth.toFixed(1).replace(".", ",")} % en 24 h)`}`,
    `Monitor: últim tick ${lastTick ? `fa ${Math.max(0, Math.round((Date.parse(now) - Date.parse(lastTick)) / 60_000))} min` : "encara no"}`,
    `Panell: ${escapeHtml(panelUrl())}`,
  ];

  if (WEEKDAY_FORMAT.format(new Date(now)) === "Mon") {
    const weekFrom = daysBefore(today, 6);
    const week = sumDays(weekFrom, today);
    const weekIssues = MonitoringRepository.issuesSince(`${weekFrom}T00:00:00.000Z`).total;
    const weekFail = MonitoringRepository.countAccess({
      from: isoAgo(now, 7 * 24 * 60 * 60_000),
      result: "fail",
    });
    const activeUsers = MonitoringRepository.countActiveUsers(weekFrom, today);

    lines.push(
      "",
      `📅 <b>Resum setmanal</b> · ${weekFrom} → ${today}`,
      `Peticions: ${intText(week.requests)} · Errors 5xx: ${intText(week.errors)}`,
      `Errors nous: ${intText(weekIssues)} · Logins fallits: ${intText(weekFail)}`,
      `Usuaris actius: ${intText(activeUsers)}`,
    );
  }

  return lines.join("\n");
}

/**
 * Digest diari a les 09:30 locals, un cop per dia (`last_digest_on`). Amb el bot
 * sense configurar no es marca com enviat: seria un digest perdut en silenci.
 */
export function runDigestIfDue(
  deps: ServiceDeps = defaultDeps,
  options: { enabled?: boolean } = {},
): boolean {
  const enabled = options.enabled ?? telegramConfigured();
  if (!enabled) {
    return false;
  }

  const now = deps.clock.nowIso();
  const today = dayOf(now);
  if (MonitoringRepository.getMeta("last_digest_on") === today) {
    return false;
  }
  if (minutesOfDay(now) < DIGEST_MINUTE_OF_DAY) {
    return false;
  }

  const text = digestText(now);
  MonitoringRepository.setMeta("last_digest_on", today);
  void deps.notifier.notifyAdmins(text, { silent: true });
  log.info({ day: today }, "Digest del monitoratge enviat");
  return true;
}
