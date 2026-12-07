import type { RequestStat, UserActivityDay } from "@territoriadf/contracts/monitoring";
import type { FastifyInstance } from "fastify";

import { MonitoringRepository } from "../db/repositories/monitoringRepository.js";
import { defaultDeps, type ServiceDeps } from "../services/deps.js";
import {
  buildSnapshot,
  recordDatabaseSize,
  runAlerts,
  runDigestIfDue,
} from "../services/monitoringAlerts.js";
import { bucketIndexOf, recordSample, resetWindow } from "../services/requestWindow.js";
import { logger } from "../utils/logger.js";
import { routeTemplate } from "./errors.js";

/**
 * Mètriques de peticions: un comptador **en memòria** que s'aboca a
 * `request_stats` i `user_activity_daily` cada 60 s i a l'aturada.
 *
 * El camí calent no toca el disc (una escriptura per petició faria de SQLite el
 * coll d'ampolla) i el flush és síncron perquè `better-sqlite3` ho és: unes
 * poques desenes de files amb `onConflictDoUpdate`, sense `await` ni transacció
 * oberta entre tasques. El buffer es perd si el procés mor de cop; el preu
 * d'això és, com a molt, el darrer minut.
 *
 * Queda fora del recompte el que no descriu l'ús de l'API: `/healthz`, `/readyz`
 * (els crida el contenidor cada pocs segons) i el SSE de seguiment (el seu
 * `onResponse` només arriba en tancar el flux, i mesuraria hores).
 */
const log = logger.child({ module: "monitoring", operation: "metrics" });

/** Camins que no es compten (per plantilla, no per URL). */
const EXCLUDED_ROUTES = new Set(["/healthz", "/readyz", "/api/tracking/stream"]);

/** Salvaguarda del buffer: una URL amb ids no ha de fer-lo créixer sense sostre. */
const MAX_KEYS = 200;

/** Petició lenta: entra a `slow_count`. */
const SLOW_MS = 1000;

/** Interval del flush i de la retenció. */
const TICK_MS = 60_000;

/**
 * Dies que es guarden les dades de cada taula (ADR 0019 i `docs/ARCHITECTURE.md` §2.4).
 * Els accessos són dades personals: 90 dies, i la IP sencera només 30.
 */
const RETENTION_DAYS = { events: 30, access: 90, summaries: 400 } as const;

/** Als 30 dies, la IP es trunca (/24 o /64) i l'agent s'esborra. */
const MINIMIZE_DAYS = 30;

/** Hora local a partir de la qual es pot fer la retenció (després dels backups de les 04:00). */
const RETENTION_MINUTE_OF_DAY = 4 * 60 + 15;

/** `day` és la clau de totes les taules de resum: hora local, no UTC. */
const DAY_FORMAT = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Madrid",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const TIME_FORMAT = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/Madrid",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** `YYYY-MM-DD` en hora d'Europa/Madrid. */
export function dayOf(iso: string): string {
  return DAY_FORMAT.format(new Date(iso));
}

/** Si la plantilla de ruta queda fora del recompte. */
export function isExcludedRoute(route: string): boolean {
  return EXCLUDED_ROUTES.has(route);
}

interface StatsEntry {
  day: string;
  method: string;
  route: string;
  count: number;
  errors: number;
  totalMs: number;
  maxMs: number;
  slowCount: number;
  /** `ms_le_50/100/300/1000`: el p95 sense desar cap petició. */
  buckets: [number, number, number, number];
}

interface ActivityEntry {
  day: string;
  userId: string;
  requests: number;
  lastAt: string | null;
}

const statsBuffer = new Map<string, StatsEntry>();
const activityBuffer = new Map<string, ActivityEntry>();

/** Una petició, tal com la veu el hook `onResponse`. */
export interface RequestSample {
  at: string;
  method: string;
  route: string;
  statusCode: number;
  durationMs: number;
  userId: string | null;
}

/**
 * Sumar una petició al buffer. Només memòria: no pot fallar ni escriure res.
 * Les peticions no autenticades també compten (a `request_stats` sí, a
 * `user_activity_daily` no: sense usuari no hi ha activitat per usuari).
 */
export function recordRequest(sample: RequestSample): void {
  if (isExcludedRoute(sample.route)) {
    return;
  }

  // La finestra de minuts és la que avaluen les alertes (5 i 15 min): no pot
  // sortir de `request_stats`, que és diari.
  recordSample(sample);

  const day = dayOf(sample.at);
  const durationMs = Math.max(0, Math.round(sample.durationMs));
  const key = `${day} ${sample.method} ${sample.route}`;

  // Amb el buffer ple, les rutes noves s'apleguen a `<other>` en lloc de
  // créixer sense sostre; les que ja hi són continuen comptant-se senceres.
  const targetKey =
    !statsBuffer.has(key) && statsBuffer.size >= MAX_KEYS ? `${day} ${sample.method} <other>` : key;

  let entry = statsBuffer.get(targetKey);
  if (!entry) {
    entry = {
      day,
      method: sample.method,
      route: targetKey === key ? sample.route : "<other>",
      count: 0,
      errors: 0,
      totalMs: 0,
      maxMs: 0,
      slowCount: 0,
      buckets: [0, 0, 0, 0],
    };
    statsBuffer.set(targetKey, entry);
  }

  entry.count += 1;
  entry.totalMs += durationMs;
  entry.maxMs = Math.max(entry.maxMs, durationMs);
  const bucket = bucketIndexOf(durationMs);
  if (bucket !== null) {
    // Buckets acumulats: 40 ms compta a `≤ 50`, `≤ 100`, `≤ 300` i `≤ 1000`.
    for (let index = bucket; index < entry.buckets.length; index++) {
      entry.buckets[index] = (entry.buckets[index] ?? 0) + 1;
    }
  }
  if (sample.statusCode >= 500) {
    entry.errors += 1;
  }
  if (durationMs > SLOW_MS) {
    entry.slowCount += 1;
  }

  if (sample.userId) {
    const activityKey = `${day} ${sample.userId}`;
    const activity = activityBuffer.get(activityKey) ?? {
      day,
      userId: sample.userId,
      requests: 0,
      lastAt: null,
    };
    activity.requests += 1;
    if (!activity.lastAt || sample.at > activity.lastAt) {
      activity.lastAt = sample.at;
    }
    activityBuffer.set(activityKey, activity);
  }
}

/**
 * Abocar el buffer a la BD. **Síncron** i idempotent en el sentit que, si ha
 * anat bé, el buffer queda buit: cridar-lo dues vegades no duplica res.
 *
 * Si la BD falla, el buffer es conserva per al pròxim intent (es perdre comptes
 * és pitjor que reintentar), i l'error només va al log.
 */
export function flushStats(): void {
  if (statsBuffer.size === 0 && activityBuffer.size === 0) {
    return;
  }

  const stats: RequestStat[] = [...statsBuffer.values()].map((entry) => ({
    day: entry.day,
    method: entry.method,
    route: entry.route,
    count: entry.count,
    errors: entry.errors,
    total_ms: entry.totalMs,
    max_ms: entry.maxMs,
    slow_count: entry.slowCount,
    ms_le_50: entry.buckets[0] ?? 0,
    ms_le_100: entry.buckets[1] ?? 0,
    ms_le_300: entry.buckets[2] ?? 0,
    ms_le_1000: entry.buckets[3] ?? 0,
  }));

  const activity: UserActivityDay[] = [...activityBuffer.values()].map((entry) => ({
    day: entry.day,
    user_id: entry.userId,
    requests: entry.requests,
    last_at: entry.lastAt,
  }));

  try {
    MonitoringRepository.upsertStats(stats);
    statsBuffer.clear();
  } catch (err) {
    log.error({ err }, "No s'ha pogut abocar els resums de peticions");
  }

  try {
    MonitoringRepository.upsertActivity(activity);
    activityBuffer.clear();
  } catch (err) {
    log.error({ err }, "No s'ha pogut abocar l'activitat per usuari");
  }
}

/** Buidar el buffer sense escriure res (tests i eines). */
export function resetStats(): void {
  statsBuffer.clear();
  activityBuffer.clear();
  resetWindow();
}

/** Data `YYYY-MM-DD` de fa `days` dies (sobre el calendari, no sobre mil·lisegons). */
export function subtractDays(day: string, days: number): string {
  const date = new Date(`${day}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() - days);
  return date.toISOString().slice(0, 10);
}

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

  log.info(result, "Retenció del monitoratge aplicada");
  return true;
}

/**
 * Una passada del temporitzador de 60 s: abocar el buffer, deixar el rastre del
 * tick, avaluar les alertes, mirar el digest i, si toca, la retenció. Cada peça
 * va en el seu `try`: una que falli no ha d'aturar les altres.
 */
export function tick(deps: ServiceDeps = defaultDeps): void {
  flushStats();

  // Les alertes han de veure el tick **anterior**: si escrivim `last_tick_at`
  // abans, la regla de «el monitoratge no desa» sempre llegiria zero.
  try {
    runAlerts(buildSnapshot(deps), deps);
  } catch (err) {
    log.error({ err }, "No s'han pogut avaluar les alertes del monitoratge");
  }

  try {
    MonitoringRepository.setMeta("last_tick_at", deps.clock.nowIso());
    recordDatabaseSize(deps);
  } catch (err) {
    log.error({ err }, "No s'ha pogut desar l'estat del monitoratge");
  }

  try {
    runDigestIfDue(deps);
  } catch (err) {
    log.error({ err }, "No s'ha pogut enviar el digest del monitoratge");
  }

  try {
    runRetentionIfDue(deps);
  } catch (err) {
    log.error({ err }, "No s'ha pogut aplicar la retenció del monitoratge");
  }
}

let timer: NodeJS.Timeout | null = null;

/**
 * Arrencar l'interval de 60 s. Inactiu amb `NODE_ENV=test` (els tests criden
 * `flushStats()` a mà) i amb `unref()` perquè un procés sense peticions no es
 * quedi viu només pel temporitzador. S'atura des del hook `onClose`.
 */
export function startMetricsTimer(deps: ServiceDeps = defaultDeps): void {
  if (process.env.NODE_ENV === "test" || timer) {
    return;
  }

  timer = setInterval(() => tick(deps), TICK_MS);
  timer.unref();
}

export function stopMetricsTimer(): void {
  if (timer) {
    clearInterval(timer);
    timer = null;
  }
}

/**
 * Registrar el comptador. Va **abans** de les rutes perquè totes passin pel
 * hook; el flush periòdic comença aquí i no fa res a l'entorn de test.
 */
export function registerMetrics(app: FastifyInstance, deps: ServiceDeps = defaultDeps): void {
  app.addHook("onResponse", (request, reply, done) => {
    recordRequest({
      at: deps.clock.nowIso(),
      method: request.method,
      route: routeTemplate(request),
      statusCode: reply.statusCode,
      durationMs: reply.elapsedTime,
      userId: request.authUser?.id ?? null,
    });
    done();
  });

  // Si algú tanca l'aplicació (shutdown o un test), el temporitzador no queda viu.
  app.addHook("onClose", () => {
    stopMetricsTimer();
  });

  startMetricsTimer(deps);
}
