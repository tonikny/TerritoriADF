// Foto de les mètriques: BD, finestra en memòria, sèrie del host i MQTT.
import { HidrantsRepository } from "../../db/repositories/hidrantsRepository.js";
import { MonitoringRepository } from "../../db/repositories/monitoringRepository.js";
import { config } from "../../utils/config.js";
import { defaultDeps, type ServiceDeps } from "../deps.js";
import { HOST_RAW_DAYS, latestHostSampleAt, readHostSnapshot } from "../hostSeries.js";
import { mqttService } from "../mqtt.js";
import { p95FromBuckets, recentTotals } from "../requestWindow.js";
import { storageStats } from "../storageStats.js";
import { minutesSinceTick, SILENCE_KEY } from "./alerts.js";
import { dayOf, daysBefore, isoAgo } from "./text.js";
import type { AlertSnapshot } from "./types.js";

/** Instant en què aquest procés va carregar el mòdul: separa reinici de bloqueig. */
const PROCESS_STARTED_AT = Date.now();

/** Foto de les mètriques a partir de la BD, la finestra en memòria i MQTT. */
export function buildSnapshot(deps: ServiceDeps = defaultDeps): AlertSnapshot {
  const now = deps.clock.nowIso();
  const today = dayOf(now);
  const last5 = recentTotals(now, 5);
  const failedByIp = MonitoringRepository.accessByIp(isoAgo(now, 15 * 60_000), "fail");
  const worst = failedByIp.reduce<{ ip: string | null; total: number }>(
    (max, row) => (row.total > max.total ? row : max),
    { ip: null, total: 0 },
  );
  const lastTick = MonitoringRepository.getMeta("last_tick_at");
  const issues = MonitoringRepository.issuesSince(isoAgo(now, 5 * 60_000));
  const clientIssues = MonitoringRepository.issuesSince(isoAgo(now, 5 * 60_000), "client");
  // Avui i els set dies anteriors: el lector en treu la finestra de 30 min i la
  // tendència del disc del cru, sense passar pel plegat setmanal.
  const hostDays = Array.from({ length: HOST_RAW_DAYS }, (_, index) => daysBefore(today, index));
  const latestHostAt = latestHostSampleAt(config.MONITOR_STATE_DIR, hostDays);
  const latestHostEpoch = latestHostAt === null ? Number.NaN : Date.parse(latestHostAt);

  return {
    now,
    requests5m: last5.requests,
    errors5m: last5.errors,
    unauthorized5m: last5.unauthorized,
    loginsOk5m: MonitoringRepository.countAccess({
      from: isoAgo(now, 5 * 60_000),
      result: "ok",
    }),
    p95Ms: p95FromBuckets(last5.readBuckets, last5.readRequests),
    maxFailedPerIp15m: worst.total,
    failedIp15m: worst.ip,
    blocked1h: MonitoringRepository.countAccess({
      from: isoAgo(now, 60 * 60_000),
      result: "blocked",
    }),
    staleOsmErrors: HidrantsRepository.countSyncStatusOlderThan(
      "ERROR",
      isoAgo(now, 24 * 60 * 60_000),
    ),
    minutesSinceTick: minutesSinceTick(lastTick, now, PROCESS_STARTED_AT),
    storageBytes: storageStats().totalBytes,
    mqttDown: !mqttService.isAvailable(),
    newIssues5m: issues.total,
    newIssueOccurrences5m: issues.occurrences,
    newClientIssues5m: clientIssues.total,
    newClientIssueOccurrences5m: clientIssues.occurrences,
    silencedUntil: MonitoringRepository.getMeta(SILENCE_KEY),
    hostSampleAgeMs: Number.isFinite(latestHostEpoch) ? Date.parse(now) - latestHostEpoch : null,
    host: readHostSnapshot(config.MONITOR_STATE_DIR, hostDays),
  };
}
