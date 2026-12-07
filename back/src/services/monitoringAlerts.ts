// Motor d'alertes i digest del monitoratge.
//
// `evaluate()` és **pura**: rep una foto de les mètriques i l'estat desat, i
// retorna els missatges i l'estat nou. Així es pot provar sense xarxa, sense
// rellotge i sense BD, i les set regles de conducta viuen en un sol lloc:
// transició (no estat), llindar + duració, histèresi, cooldown per clau a la BD,
// agrupació, recuperació només per als P1 i silenci de desplegament.
//
// L'ordre dels missatges i el contingut són els de la fitxa
// (`local-doc/branches/monitoratge/monitoratge.md`): què passa, a qui afecta,
// des de quan i què mirar. Cap secret ni cos de petició; la IP sí, perquè el xat
// és el de l'admin i ja la veu al panell.
import fs from "node:fs";
import path from "node:path";

import { HidrantsRepository } from "../db/repositories/hidrantsRepository.js";
import { MonitoringRepository } from "../db/repositories/monitoringRepository.js";
import { logger } from "../utils/logger.js";
import { telegramConfigured } from "../utils/telegram.js";
import { config } from "../utils/config.js";
import { defaultDeps, type ServiceDeps } from "./deps.js";
import {
  HOST_RAW_DAYS,
  HOST_WINDOW_SAMPLES,
  hostSeriesState,
  isHostStale,
  readHostSnapshot,
  type HostSeriesState,
  type HostSnapshot,
} from "./hostSeries.js";
import { panelUrl } from "./monitoring.js";
import { mqttService } from "./mqtt.js";
import { p95FromBuckets, recentTotals } from "./requestWindow.js";

const log = logger.child({ module: "monitoring", operation: "alerts" });

export type AlertLevel = "P1" | "P2";

/** Finestra dels P2: fora d'aquestes hores l'avís s'ajorna, no es perd. */
const P2_WINDOW = { from: 8 * 60, to: 22 * 60 };

/** Cooldown per clau: el mateix que el dels errors (`monitoring_issues.last_alert_at`). */
const COOLDOWN_MS = 30 * 60 * 1000;

/** Hora local a partir de la qual surt el digest (mitja hora després del host). */
export const DIGEST_MINUTE_OF_DAY = 9 * 60 + 30;

/** Instant en què aquest procés va carregar el mòdul: separa reinici de bloqueig. */
const PROCESS_STARTED_AT = Date.now();

/** Clau de `monitoring_meta` on viu l'estat de totes les regles. */
const STATE_KEY = "alerts_state";

/** Clau de `monitoring_meta` amb el silenci de desplegament (ISO). */
const SILENCE_KEY = "silenced_until";

/** Foto de les mètriques que avalua el motor. Tot el que no hi és, no s'alerta. */
export interface AlertSnapshot {
  /** ISO de l'instant de la passada. */
  now: string;
  /** Peticions i errors ≥ 500 dels últims 5 min (finestra en memòria). */
  requests5m: number;
  errors5m: number;
  /** 401 dels últims 5 min i logins correctes de la mateixa finestra. */
  unauthorized5m: number;
  loginsOk5m: number;
  /** p95 aproximat de les rutes de lectura; `null` si no hi ha prou mostra. */
  p95Ms: number | null;
  /** Màxim de logins fallits des d'una sola IP en 15 min. */
  maxFailedPerIp15m: number;
  failedIp15m: string | null;
  blocked1h: number;
  /** Hidrants en `ERROR` que no s'han tocat en 24 h. */
  staleOsmErrors: number;
  /** Minuts des de l'últim tick del buffer; `null` si encara no n'hi ha hagut. */
  minutesSinceTick: number | null;
  mqttDown: boolean;
  /** Fingerprints nous dels últims 5 min i les seves ocurrències. */
  newIssues5m: number;
  newIssueOccurrences5m: number;
  /** El mateix, però dels errors del navegador (origen `client`). */
  newClientIssues5m: number;
  newClientIssueOccurrences5m: number;
  /** Silenci de desplegament: cap avís fins a aquest ISO. */
  silencedUntil: string | null;
  /** Sèrie de capacitat del host; `null` si no hi és (per exemple en desenvolupament). */
  host: HostSnapshot | null;
}

/** Estat d'una regla. Es desa a `monitoring_meta` perquè sobrevisqui un reinici. */
export interface RuleState {
  active: boolean;
  above_since: string | null;
  ticks: number;
  last_sent_at: string | null;
  /** Si l'activació actual ha enviat missatge (una recuperació sense avís no envia res). */
  notified: boolean;
}

export type AlertStates = Record<string, RuleState>;

export interface AlertMessage {
  key: string;
  level: AlertLevel;
  text: string;
}

interface Rule {
  key: string;
  level: AlertLevel;
  /** Ticks seguits per sobre del llindar abans d'avisar. */
  ticks: number;
  high: number;
  /** Per sota d'aquest valor es considera resolt (histèresi). */
  low: number;
  /** Finestra horària pròpia; sense, la dels P2. */
  window?: { from: number; to: number };
  value: (snapshot: AlertSnapshot) => number | null;
  fire: (value: number, snapshot: AlertSnapshot, since: string | null) => string;
  recover?: (value: number, snapshot: AlertSnapshot) => string;
}

const MQTT_WINDOW = { from: 7 * 60, to: 21 * 60 };

const RULES: readonly Rule[] = [
  {
    key: "rate_5xx",
    level: "P1",
    ticks: 5,
    high: 20,
    low: 15,
    value: (s) => (s.requests5m >= 50 ? (s.errors5m * 1_000) / s.requests5m : null),
    fire: (rate, s, since) =>
      [
        "🔴 P1 · Errors 5xx en allau",
        `Valor: ${rateText(rate)} (${s.errors5m} errors en ${intText(s.requests5m)} peticions en 5 min; llindar 20 ‰)`,
        `Des de: ${sinceText(since, s.now)}`,
        `Panell: ${escapeHtml(panelUrl())}`,
        "Què mirar: els errors agrupats del panell i l'últim desplegament",
      ].join("\n"),
    recover: (rate) =>
      [
        "✅ P1 resolt · Errors 5xx en allau",
        `Valor: ${rateText(rate)} (per sota de 15 ‰)`,
        `Panell: ${escapeHtml(panelUrl())}`,
      ].join("\n"),
  },
  {
    key: "latency_p95",
    level: "P2",
    ticks: 3,
    high: 300,
    low: 250,
    value: (s) => s.p95Ms,
    fire: (p95, s, since) =>
      [
        "🟠 P2 · Latència alta",
        `Valor: p95 ${Math.round(p95)} ms (llindar 300 ms)`,
        `Des de: ${sinceText(since, s.now)}`,
        `Panell: ${escapeHtml(panelUrl())}`,
        "Què mirar: el rànquing de rutes del resum i el disc del host",
      ].join("\n"),
  },
  {
    key: "osm_error",
    level: "P2",
    // Les 24 h ja les porta el valor (`updated_at`); acumular-hi 24 h més de
    // ticks faria que l'avís arribés a les 48 h del primer error.
    ticks: 1,
    high: 0.5,
    low: 0.5,
    value: (s) => s.staleOsmErrors,
    fire: (count, s, since) =>
      [
        "🟠 P2 · Hidrants en error d'OSM",
        `Valor: ${intText(count)} en ERROR sense moure's en 24 h`,
        `Des de: ${sinceText(since, s.now)}`,
        `Panell: ${escapeHtml(panelUrl())}`,
        "Què mirar: el panell d'OSM i el token de l'API",
      ].join("\n"),
  },
  {
    key: "failed_logins",
    level: "P2",
    ticks: 15,
    high: 9.5,
    low: 4,
    value: (s) => s.maxFailedPerIp15m,
    fire: (count, s) =>
      [
        "🟠 P2 · Logins fallits seguits",
        `Valor: ${intText(count)} fallits en 15 min des de ${escapeHtml(s.failedIp15m ?? "una IP desconeguda")}`,
        `Panell: ${escapeHtml(panelUrl())}`,
        "Què mirar: si és algú que s'equivoca o un atac; el fre de login ja bloqueja",
      ].join("\n"),
  },
  {
    key: "blocked_logins",
    level: "P2",
    ticks: 5,
    high: 4.5,
    low: 1,
    value: (s) => s.blocked1h,
    fire: (count) =>
      [
        "🟠 P2 · Bloquejos del fre de login",
        `Valor: ${intText(count)} en 1 h (llindar 5)`,
        `Panell: ${escapeHtml(panelUrl())}`,
        "Què mirar: la IP i l'usuari dels accessos bloquejats",
      ].join("\n"),
  },
  {
    key: "unauthorized_flood",
    level: "P1",
    ticks: 5,
    high: 100,
    low: 20,
    value: (s) => (s.loginsOk5m === 0 ? s.unauthorized5m : 0),
    fire: (count, s, since) =>
      [
        "🔴 P1 · 401 massiu sense cap login correcte",
        `Valor: ${intText(count)} respostes 401 en 5 min`,
        `Des de: ${sinceText(since, s.now)}`,
        `Panell: ${escapeHtml(panelUrl())}`,
        "Què mirar: la cookie de sessió, el proxy i l'últim desplegament",
      ].join("\n"),
    recover: (count) =>
      [
        "✅ P1 resolt · 401 massiu",
        `Valor: ${intText(count)} respostes 401 en 5 min (per sota de 20)`,
      ].join("\n"),
  },
  {
    key: "mqtt_down",
    level: "P2",
    ticks: 15,
    high: 0.5,
    low: 0.5,
    window: MQTT_WINDOW,
    value: (s) => (s.mqttDown ? 1 : 0),
    fire: (_value, s, since) =>
      [
        "🟠 P2 · MQTT desconnectat",
        `Des de: ${sinceText(since, s.now)}`,
        `Panell: ${escapeHtml(panelUrl())}`,
        "Què mirar: el contenidor de Mosquitto i el mapa de seguiment",
      ].join("\n"),
  },
  {
    key: "stale_tick",
    level: "P2",
    // La duració és el propi valor (> 10 min des de l'últim tick): un sol tick
    // endarrerit ja és el senyal, perquè el següent tornarà a posar el comptador a zero.
    ticks: 1,
    high: 10,
    low: 5,
    value: (s) => s.minutesSinceTick,
    fire: (minutes) =>
      [
        "🟠 P2 · El monitoratge no desa",
        `Valor: ${Math.round(minutes)} min sense tick (llindar 10)`,
        `Panell: ${escapeHtml(panelUrl())}`,
        "Què mirar: el log del backend i la salut de la BD",
      ].join("\n"),
  },
  {
    key: "issues_burst",
    level: "P1",
    ticks: 1,
    high: 4.5,
    low: 0.5,
    value: (s) => s.newIssues5m,
    fire: (count, s) =>
      [
        "🔴 P1 · Allau d'errors nous",
        `Valor: ${intText(count)} errors nous en 5 min, ${occurrencesText(s.newIssueOccurrences5m)}`,
        `Panell: ${escapeHtml(panelUrl())}`,
        "Què mirar: la llista d'errors oberts; l'últim desplegament explica la resta",
      ].join("\n"),
  },
  {
    // Regla pròpia dels errors del navegador: `issues_burst` només mira els del
    // backend, perquè un front trencat i una API trencada no es diagnosticen
    // igual. Dos ticks (dos minuts) perquè un error sol no soni, i la finestra
    // dels P2 per no despertar ningú per una excepció de render.
    key: "client_errors",
    level: "P2",
    ticks: 2,
    high: 0.5,
    low: 0.5,
    value: (s) => s.newClientIssues5m,
    fire: (count, s) =>
      [
        "🟠 P2 · Errors al navegador",
        `Valor: ${intText(count)} ${count === 1 ? "error nou" : "errors nous"} al navegador en 5 min, ${occurrencesText(s.newClientIssueOccurrences5m)}`,
        `Panell: ${escapeHtml(panelUrl())}`,
        "Què mirar: la llista d'errors del panell; si ve d'un desplegament, la pàgina o el chunk que s'ha trencat",
      ].join("\n"),
  },
  {
    key: "host_oom",
    level: "P1",
    // Excepció documentada a la recuperació dels P1: un OOM és un esdeveniment,
    // no un estat. Quan la mort surt de la finestra de 30 min la regla es
    // desactiva en silenci; un «resolt» només afirmaria que no n'hi ha hagut cap
    // més, i la propera mort torna a avisar (amb el cooldown de 30 min).
    ticks: 1,
    high: 0.5,
    low: 0.5,
    value: (s) => (s.host ? s.host.oomKills : null),
    fire: (count) =>
      [
        "🔴 P1 · OOM kill al host",
        `Valor: ${intText(count)} processos morts pel kernel en 30 min`,
        `Panell: ${escapeHtml(panelUrl())}`,
        "Què mirar: la memòria dels contenidors (docker stats) i el swap del host",
      ].join("\n"),
  },
  {
    key: "host_psi_mem",
    level: "P2",
    ticks: 1,
    high: 10,
    low: 5,
    // El text diu «màxim de 30 min»: amb menys de sis mostres encara no ho és, i
    // un sol pic de 5 min no ha de sonar.
    value: (s) => (s.host && s.host.samples >= HOST_WINDOW_SAMPLES ? s.host.psiMemFull : null),
    fire: (psi) =>
      [
        "🟠 P2 · Memòria del host sota pressió",
        `Valor: PSI full ${psi.toFixed(1).replace(".", ",")} % (màxim de 30 min; llindar 10 %)`,
        `Panell: ${escapeHtml(panelUrl())}`,
        "Què mirar: docker stats i el swap; si no baixa, cal més RAM",
      ].join("\n"),
  },
  {
    key: "host_swap",
    level: "P2",
    ticks: 1,
    high: 50,
    low: 45,
    // Sense si/so, el swap ocupat és memòria parada i no pressió (el mateix criteri
    // que el veredicte de `capacity-report.sh`).
    value: (s) => (s.host ? (s.host.swapActive ? s.host.swapUsedPct : 0) : null),
    fire: (pct) =>
      [
        "🟠 P2 · El host fa servir swap de debò",
        `Valor: swap al ${pct.toFixed(1).replace(".", ",")} % amb si/so actius (llindar 50 %)`,
        `Panell: ${escapeHtml(panelUrl())}`,
        "Què mirar: la memòria dels contenidors; el swap sol no és pressió",
      ].join("\n"),
  },
  {
    key: "host_load",
    level: "P2",
    ticks: 1,
    high: 1.5,
    low: 1,
    // Mateixa finestra que el PSI: mitjana de 30 min o res.
    value: (s) => (s.host && s.host.samples >= HOST_WINDOW_SAMPLES ? s.host.loadPerCore : null),
    fire: (load) =>
      [
        "🟠 P2 · CPU del host curta",
        `Valor: load1 ${load.toFixed(1).replace(".", ",")} per nucli (màxim de 30 min; llindar 1,5)`,
        `Panell: ${escapeHtml(panelUrl())}`,
        "Què mirar: docker stats i el push d'OSM; si es manté, cal més vCPU",
      ].join("\n"),
  },
  {
    key: "host_disk",
    level: "P2",
    ticks: 1,
    // El valor és el marge: positiu vol dir que s'omple en menys de 30 dies.
    high: 0.5,
    low: 0.5,
    value: (s) => (s.host?.disk ? 30 - s.host.disk.daysToFull : null),
    fire: (_margin, s) =>
      [
        "🟠 P2 · El disc s'omple",
        `Valor: quedarien ${intText(s.host?.disk?.daysToFull ?? 0)} dies al 90 % (llindar 30 dies)`,
        `Muntatge: ${escapeHtml(s.host?.disk?.mount ?? "—")} al ${(s.host?.disk?.usedPct ?? 0).toFixed(1).replace(".", ",")} %`,
        `Panell: ${escapeHtml(panelUrl())}`,
        "Què mirar: el docker system df i els logs; abans de comprar disc, poda",
      ].join("\n"),
  },
];

const MINUTE_FORMAT = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/Madrid",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

const TIME_FORMAT = new Intl.DateTimeFormat("ca-ES", {
  timeZone: "Europe/Madrid",
  hour: "2-digit",
  minute: "2-digit",
});

const DAY_FORMAT = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Madrid",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const DATE_FORMAT = new Intl.DateTimeFormat("ca-ES", {
  timeZone: "Europe/Madrid",
  day: "2-digit",
  month: "2-digit",
});

const WEEKDAY_FORMAT = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/Madrid",
  weekday: "short",
});

const NUMBER_FORMAT = new Intl.NumberFormat("ca-ES");

function intText(value: number): string {
  return NUMBER_FORMAT.format(Math.round(value));
}

/** Taxa per cada 1.000, amb coma decimal («1,2 ‰»). */
export function rateText(rate: number): string {
  return `${rate.toFixed(1).replace(".", ",")} ‰`;
}

export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function occurrencesText(count: number): string {
  return count === 1 ? "1 ocurrència" : `${intText(count)} ocurrències`;
}

/** Minuts des de mitjanit en hora local. */
function minutesOfDay(iso: string): number {
  const [hour, minute] = MINUTE_FORMAT.format(new Date(iso)).split(":").map(Number);
  return (hour ?? 0) * 60 + (minute ?? 0);
}

function dayOf(iso: string): string {
  return DAY_FORMAT.format(new Date(iso));
}

function daysBefore(day: string, days: number): string {
  const date = new Date(`${day}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() - days);
  return date.toISOString().slice(0, 10);
}

function isoAgo(now: string, ms: number): string {
  return new Date(Date.parse(now) - ms).toISOString();
}

function sinceText(since: string | null, now: string): string {
  if (!since) {
    return "ara";
  }
  const minutes = Math.max(1, Math.round((Date.parse(now) - Date.parse(since)) / 60_000));
  const duration = minutes < 60 ? `${minutes} min` : `${Math.round(minutes / 60)} h`;
  return `${TIME_FORMAT.format(new Date(since))} (fa ${duration})`;
}

function emptyState(): RuleState {
  return { active: false, above_since: null, ticks: 0, last_sent_at: null, notified: false };
}

function withinCooldown(lastSentAt: string | null, now: string): boolean {
  if (!lastSentAt) {
    return false;
  }
  const elapsed = Date.parse(now) - Date.parse(lastSentAt);
  return Number.isFinite(elapsed) && elapsed >= 0 && elapsed < COOLDOWN_MS;
}

function isWithinWindow(iso: string, window: { from: number; to: number }): boolean {
  const minutes = minutesOfDay(iso);
  return minutes >= window.from && minutes < window.to;
}

function isSilenced(snapshot: AlertSnapshot): boolean {
  return (
    snapshot.silencedUntil !== null && Date.parse(snapshot.silencedUntil) > Date.parse(snapshot.now)
  );
}

/**
 * Avaluar totes les regles sobre una foto. Retorna només el que s'ha d'enviar i
 * l'estat nou: no toca la BD, no llegeix el rellotge i no envia res.
 */
export function evaluate(
  snapshot: AlertSnapshot,
  states: AlertStates,
): { messages: AlertMessage[]; states: AlertStates } {
  const messages: AlertMessage[] = [];
  const next: AlertStates = {};
  // Una sèrie aturada no és una foto del present: les regles del host no han de
  // sonar amb la darrera mostra d'ahir.
  const current =
    snapshot.host && isHostStale(snapshot.host, snapshot.now)
      ? { ...snapshot, host: null }
      : snapshot;
  const silenced = isSilenced(current);

  for (const rule of RULES) {
    const previous = states[rule.key] ?? emptyState();
    const state: RuleState = { ...previous };

    // Amb silenci (desplegament) no es mou res: quan s'aixequi, la duració
    // torna a comptar-se i no s'avisa d'un reinici previst.
    if (silenced) {
      next[rule.key] = state;
      continue;
    }

    const value = rule.value(current);
    if (value === null) {
      // Sense dada no es pot avaluar; si no estava activa, es reinicia la duració.
      if (!state.active) {
        state.ticks = 0;
        state.above_since = null;
      }
      next[rule.key] = state;
      continue;
    }

    const canSend = rule.level === "P1" || isWithinWindow(current.now, rule.window ?? P2_WINDOW);

    if (!state.active) {
      if (value >= rule.high) {
        state.ticks += 1;
        if (state.above_since === null) {
          state.above_since = current.now;
        }
        if (state.ticks >= rule.ticks && canSend) {
          // El cooldown no impedeix l'activació, només el missatge: la regla
          // queda armada i no reenviarà fins que torni a creuar-se.
          if (!withinCooldown(state.last_sent_at, current.now)) {
            messages.push({
              key: rule.key,
              level: rule.level,
              text: rule.fire(value, current, state.above_since),
            });
            state.last_sent_at = current.now;
            state.notified = true;
          }
          state.active = true;
        }
      } else {
        state.ticks = 0;
        state.above_since = null;
      }
    } else if (value < rule.low) {
      state.active = false;
      state.ticks = 0;
      state.above_since = null;
      if (rule.recover && state.notified && canSend) {
        messages.push({ key: rule.key, level: rule.level, text: rule.recover(value, current) });
      }
      state.notified = false;
    }

    next[rule.key] = state;
  }

  return { messages, states: next };
}

/** Llegir l'estat desat; un JSON trencat no ha de deixar el monitoratge mut. */
export function loadStates(): AlertStates {
  const raw = MonitoringRepository.getMeta(STATE_KEY);
  if (!raw) {
    return {};
  }
  try {
    const parsed = JSON.parse(raw) as unknown;
    return typeof parsed === "object" && parsed !== null ? (parsed as AlertStates) : {};
  } catch {
    log.warn("L'estat de les alertes no era JSON: es torna a començar");
    return {};
  }
}

/**
 * Minuts des de l'últim tick. Retorna `null` si el tick és anterior a aquesta
 * arrencada: un reinici no és que el monitoratge s'hagi encallat, i el primer
 * tick no ha de disparar cap avís.
 */
export function minutesSinceTick(
  lastTickAt: string | null,
  now: string,
  startedAt: number,
): number | null {
  if (!lastTickAt) {
    return null;
  }
  const last = Date.parse(lastTickAt);
  const end = Date.parse(now);
  if (!Number.isFinite(last) || !Number.isFinite(end) || last < startedAt) {
    return null;
  }
  return Math.max(0, (end - last) / 60_000);
}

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
    mqttDown: !mqttService.isAvailable(),
    newIssues5m: issues.total,
    newIssueOccurrences5m: issues.occurrences,
    newClientIssues5m: clientIssues.total,
    newClientIssueOccurrences5m: clientIssues.occurrences,
    silencedUntil: MonitoringRepository.getMeta(SILENCE_KEY),
    // Avui i els set dies anteriors: el lector en treu la finestra de 30 min i
    // la tendència del disc del cru, sense passar pel plegat setmanal.
    host: readHostSnapshot(
      config.MONITOR_STATE_DIR,
      Array.from({ length: HOST_RAW_DAYS }, (_, index) => daysBefore(today, index)),
    ),
  };
}

let warnedDisabled = false;

/**
 * Avaluar i enviar. Els avisos surten amb notificació (sonen); el digest i el
 * resum setmanal, muts. Si el bot no està configurat no s'envia res i **no es
 * desa l'estat**: el dia que es configuri, la duració torna a comptar.
 */
export function runAlerts(
  snapshot: AlertSnapshot,
  deps: ServiceDeps = defaultDeps,
  options: { enabled?: boolean } = {},
): AlertMessage[] {
  const enabled = options.enabled ?? telegramConfigured();
  if (!enabled) {
    if (!warnedDisabled) {
      log.warn(
        "Alertes del monitoratge desactivades: falten TELEGRAM_BOT_TOKEN o TELEGRAM_CHAT_ID",
      );
      warnedDisabled = true;
    }
    return [];
  }

  const { messages, states } = evaluate(snapshot, loadStates());
  MonitoringRepository.setMeta(STATE_KEY, JSON.stringify(states));

  for (const message of messages) {
    void deps.notifier.notifyAdmins(message.text, { silent: false });
  }
  return messages;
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

/** Estat llegible per al panell (el que no és a la BD, no s'inventa). */
export function monitorHealth(deps: ServiceDeps = defaultDeps): {
  last_tick_at: string | null;
  last_digest_on: string | null;
  last_retention_at: string | null;
  alerts_enabled: boolean;
  silenced_until: string | null;
  host_series: HostSeriesState;
  proxy_trusted: boolean;
} {
  const now = deps.clock.nowIso();
  const today = dayOf(now);
  return {
    last_tick_at: MonitoringRepository.getMeta("last_tick_at"),
    last_digest_on: MonitoringRepository.getMeta("last_digest_on"),
    last_retention_at: MonitoringRepository.getMeta("last_retention_at"),
    alerts_enabled: telegramConfigured(),
    silenced_until: MonitoringRepository.getMeta(SILENCE_KEY),
    // Amb el dia anterior n'hi ha prou per distingir «no muntada» d'«aturada».
    host_series: hostSeriesState(config.MONITOR_STATE_DIR, [today, daysBefore(today, 1)], now),
    // Sense `TRUST_PROXY` darrere d'un proxy, `request.ip` és la del proxy: el
    // registre d'accessos desa una IP que no és del client i els frens per IP
    // (login, Telegram i errors del navegador) compten per a tota la instal·lació.
    proxy_trusted: config.TRUST_PROXY,
  };
}
