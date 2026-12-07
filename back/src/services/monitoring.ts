// Captura dels errors ≥ 500 del propi backend.
//
// És l'únic lloc que decideix quan una ocurrència es desa i quan sona el
// Telegram; el repositori només sap desar i llegir. El punt d'enganxall és
// `plugins/errors.ts`, que hi passa les tres branques que poden acabar en ≥ 500
// dins d'un `try` que no pot fer fallar la resposta.
import { randomUUID } from "node:crypto";

import type { MonitoringEventContext, MonitoringIssue } from "@territoriadf/contracts/monitoring";

import { MonitoringRepository } from "../db/repositories/monitoringRepository.js";
import type { ErrorCode } from "../errors.js";
import { config } from "../utils/config.js";
import { redactText } from "../utils/privacy.js";
import { defaultDeps, type ServiceDeps } from "./deps.js";

/** Un event complet per fingerprint cada 5 min; la resta només incrementen `count`. */
export const EVENT_WINDOW_MS = 5 * 60 * 1000;

/** Cooldown d'un avís de Telegram per fingerprint (`monitoring_issues.last_alert_at`). */
export const ALERT_COOLDOWN_MS = 30 * 60 * 1000;

/** Sense aparèixer tanta estona, la tornada d'un fingerprint és una reaparició. */
export const REAPPEARANCE_MS = 30 * 60 * 1000;

const MESSAGE_MAX = 500;
const TOP_FRAME_MAX = 200;
const STACK_FRAMES = 20;
const REDACTED = "[REDACTED]";

/** Claus de paràmetre que no s'han de desar al context (secret del webhook, token...). */
const SECRET_PARAM = /secret|token|password|code/i;

/** «09:14» en hora local d'Europa/Madrid, com la resta del monitoratge. */
const TIME_FORMAT = new Intl.DateTimeFormat("ca-ES", {
  timeZone: "Europe/Madrid",
  hour: "2-digit",
  minute: "2-digit",
});

/** Petició on ha passat l'error: el que cal per creuar-lo amb el log. */
export interface ErrorOccurrence {
  requestId: string;
  method: string;
  /** Plantilla de ruta (`/api/hidrants/:id`), no la URL. */
  route: string;
  userId: string | null;
  /** Paràmetres de ruta ja resolts; s'hi desen amb el valor. */
  params?: Record<string, unknown>;
  /** Query string: **només les claus**, que els valors poden ser dades personals. */
  query?: Record<string, unknown>;
}

export interface RecordErrorInput {
  request: ErrorOccurrence;
  error: unknown;
  code: ErrorCode;
  statusCode: number;
}

function truncate(value: string, max: number): string {
  return value.length > max ? `${value.slice(0, max)}…` : value;
}

/** El missatge viatja amb `parse_mode: "HTML"`: no pot trencar l'etiqueta. */
function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

/**
 * Treu `:línia:columna` del final d'un marc: `at fn (/app/x.js:12:34)` →
 * `at fn (/app/x.js)`. Un desplegament mou les línies del mateix codi; sense
 * normalitzar, l'error tornaria a obrir una fila nova a cada desplegament.
 */
export function normalizeFrame(frame: string): string {
  return frame.replace(/:(\d+)(?::\d+)?\)$/, ")").replace(/:(\d+)(?::\d+)?$/, "");
}

/**
 * Marc de Gecko: `fn@ubicació:línia[:columna]`, amb el nom opcional. La
 * ubicació pot ser una URL del bundle o un camí font ja traduït.
 *
 * És la versió laxa de `GECKO_FRAME` de `sourceMaps.ts`, que exigeix URL
 * absoluta perquè d'allà en surt el mapa que es demana, i fa parella amb la de
 * `firstFrameOf` (`front/src/shared/errors/clientErrorReporter.ts`). Si canvia
 * la forma que escriu un navegador, cal tocar les tres.
 */
const GECKO_FRAME = /^[^@\n]*@[^@\s]+:\d+(?::\d+)?$/;

/**
 * Primer marc de la pila fora de `node_modules`: el que apunta al codi propi,
 * sense la línia ni la columna. Es miren primer les formes de V8 (`at …`) i
 * només si no n'hi ha cap es busquen les de Gecko (`fn@…`): una pila de Node o
 * de Chrome no s'ha de poder confondre amb una línia de missatge que porti una
 * `@` i una posició al final.
 */
export function topFrameOf(stack: string | undefined): string | null {
  if (!stack) {
    return null;
  }

  const lines = stack
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => !line.includes("node_modules"));

  const v8 = lines.find((frame) => frame.startsWith("at "));
  if (v8) {
    return truncate(normalizeFrame(v8), TOP_FRAME_MAX);
  }

  const gecko = lines.find((frame) => GECKO_FRAME.test(frame));
  return gecko ? truncate(normalizeFrame(gecko), TOP_FRAME_MAX) : null;
}

/**
 * `code` + mètode + plantilla de ruta (+ `top_frame` si el codi és
 * `INTERNAL_ERROR`). El text del missatge no hi entra: el mateix error amb un
 * `id` diferent és una sola fila. Dos errors diferents amb la mateixa ruta no es
 * confonen només quan el codi és `INTERNAL_ERROR`, que és el cas en què
 * `code|mètode|ruta` no els distingeix.
 */
export function fingerprintOf(input: {
  code: ErrorCode;
  method: string;
  route: string;
  topFrame: string | null;
}): string {
  const base = `${input.code}|${input.method}|${input.route}`;
  // El marc ja arriba normalitzat de `topFrameOf`, però es normalitza també
  // ací: qui hi passi una pila crua tampoc no depèn de la línia ni la columna.
  const frame = input.topFrame ? normalizeFrame(input.topFrame) : null;
  return input.code === "INTERNAL_ERROR" && frame ? `${base}|${frame}` : base;
}

/** `3/11`: dia i mes, per al «primera vegada» de l'avís. */
const SHORT_DATE = new Intl.DateTimeFormat("ca-ES", {
  timeZone: "Europe/Madrid",
  day: "numeric",
  month: "numeric",
});

/** `22:14 (fa 5 min)`: quan va tornar, amb la distància si el rellotge la sap. */
function reopenTextOf(iso: string, at: string): string {
  const elapsed = elapsedMs(iso, at);
  const time = timeOf(iso);
  return escapeHtml(elapsed === null ? time : `${time} (fa ${durationText(elapsed)})`);
}

function shortDateOf(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? escapeHtml(iso) : SHORT_DATE.format(date);
}

function timeOf(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? iso : TIME_FORMAT.format(date);
}

/** Mil·lisegons entre dues dates ISO; `null` si alguna no és una data. */
function elapsedMs(fromIso: string, toIso: string): number | null {
  const from = Date.parse(fromIso);
  const to = Date.parse(toIso);
  return Number.isNaN(from) || Number.isNaN(to) ? null : to - from;
}

/** Un event complet cada `EVENT_WINDOW_MS`; la resta només compten. */
export function shouldRecordEvent(at: string, lastEventAt: string | null): boolean {
  const elapsed = lastEventAt ? elapsedMs(lastEventAt, at) : null;
  return elapsed === null || elapsed >= EVENT_WINDOW_MS;
}

/**
 * Avís per fingerprint nou o reaparició. El cooldown de 30 min mana sobre tot
 * la resta: dos avisos del mateix fingerprint mai no són a menys de mitja hora.
 */
export function shouldAlert(options: {
  created: boolean;
  at: string;
  previousLastSeen: string | null;
  lastAlertAt: string | null;
  /** Estat del fingerprint abans d'aquesta ocurrència; `null` si és nou. */
  previousStatus?: MonitoringIssue["status"] | null;
}): boolean {
  const sinceAlert = options.lastAlertAt ? elapsedMs(options.lastAlertAt, options.at) : null;
  if (sinceAlert !== null && sinceAlert < ALERT_COOLDOWN_MS) {
    return false;
  }
  if (options.created) {
    return true;
  }
  // ADR 0026: un error ignorat no sona per molt que torni —el comptador i el
  // digest ja el fan visible—; si es vol el P1, es reobre a mà.
  if (options.previousStatus === "ignored") {
    return false;
  }
  const quiet = options.previousLastSeen ? elapsedMs(options.previousLastSeen, options.at) : null;
  return quiet !== null && quiet >= REAPPEARANCE_MS;
}

function eventContext(request: ErrorOccurrence): MonitoringEventContext {
  const context: MonitoringEventContext = {};
  const params = Object.entries(request.params ?? {});
  if (params.length > 0) {
    // El secret del webhook de Telegram viatja al camí (`/api/telegram/webhook/:secret`);
    // al context hi va censurat, com al log amb `maskSecretUrl`.
    context.params = Object.fromEntries(
      params.map(([key, value]) => [key, SECRET_PARAM.test(key) ? REDACTED : String(value)]),
    );
  }
  if (request.query && Object.keys(request.query).length > 0) {
    context.query = Object.keys(request.query);
  }
  return context;
}

function errorMessageOf(error: unknown): string {
  const raw =
    error instanceof Error ? error.message : typeof error === "string" ? error : String(error);
  // El missatge el pot escriure l'entrada d'un usuari (un nom, un correu, una
  // URL amb token): es redacta abans de desar-lo (ADR 0019).
  return redactText(raw, MESSAGE_MAX);
}

function stackHeadOf(stack: string | undefined): string | null {
  if (!stack) {
    return null;
  }
  const frames = stack.split("\n").filter((line) => line.trim().startsWith("at "));
  return frames.length > 0 ? frames.slice(0, STACK_FRAMES).join("\n") : null;
}

/**
 * Enllaç al panell a partir del domini. `BASE_DOMAIN_URL` pot portar esquema o
 * camí (com fa `utils/appUrl.ts`), i no s'ha de duplicar l'`https://`.
 */
export function panelUrl(base: string = config.BASE_DOMAIN_URL): string {
  const host = base.replace(/^https?:\/\//i, "").replace(/\/.*$/, "");
  return `https://${host}/panel?tab=ajustos`;
}

/** «6 min», «4 h» o «3 dies»: un avís vell no ha de dir «fa 4320 min». */
export function durationText(ms: number): string {
  const minutes = Math.max(1, Math.round(ms / 60_000));
  if (minutes < 60) {
    return `${minutes} min`;
  }
  const hours = Math.round(minutes / 60);
  if (hours < 24) {
    return `${hours} h`;
  }
  const days = Math.round(hours / 24);
  return days === 1 ? "1 dia" : `${days} dies`;
}

/** «1 ocurrència» / «N ocurrències». */
export function occurrencesText(count: number): string {
  return count === 1 ? "1 ocurrència" : `${count} ocurrències`;
}

/**
 * Missatge d'avis: «què passa, on, des de quan, referència i què mirar», res
 * més. El text de l'error no hi entra (pot portar dades de la petició): hi va el
 * codi, que ja diu de quin cas es tracta.
 */
export function alertText(options: {
  issue: MonitoringIssue;
  requestId: string;
  reappeared: boolean;
  at: string;
}): string {
  const { issue, requestId, reappeared, at } = options;
  const since = elapsedMs(issue.first_seen, at);
  const sinceText =
    since === null
      ? timeOf(issue.first_seen)
      : `${timeOf(issue.first_seen)} (fa ${durationText(since)})`;
  // Un error que torna porta dues dates (ADR 0026): des de quan ha tornat —la
  // última reobertura automàtica— i quan es va veure per primera vegada, que és
  // el que diu si és una recaiguda o un error vell que s'havia resolt.
  const historyText =
    reappeared && issue.reopened_at !== null
      ? `Torna des de: ${reopenTextOf(issue.reopened_at, at)} · primera vegada ${shortDateOf(issue.first_seen)} · ${occurrencesText(issue.count)}`
      : `Des de: ${escapeHtml(sinceText)} · ${occurrencesText(issue.count)}`;

  return [
    reappeared ? "🔴 P1 · L'error torna a l'API" : "🔴 P1 · Error nou a l'API",
    `Ruta: ${escapeHtml(issue.method)} ${escapeHtml(issue.route)} (${escapeHtml(issue.code)})`,
    historyText,
    `Ref: ${escapeHtml(requestId.slice(0, 8))}`,
    `Panell: ${escapeHtml(panelUrl())}`,
    `Què mirar: el stack de ${escapeHtml(issue.code)} i l'últim desplegament`,
  ].join("\n");
}

/**
 * Apunta un error ≥ 500: agrupa, desa l'ocurrència completa cada 5 min i avisa
 * per Telegram si el fingerprint és nou o ha tornat.
 *
 * El rellotge és el port `Clock`: el servei no llegeix `new Date()` i un test
 * pot fer avançar el temps sense esperar.
 */
export function recordError(input: RecordErrorInput, deps: ServiceDeps = defaultDeps): void {
  const at = deps.clock.nowIso();
  const stack = input.error instanceof Error ? input.error.stack : undefined;
  const topFrame = topFrameOf(stack);

  const { issue, created, previous } = MonitoringRepository.recordIssue({
    fingerprint: fingerprintOf({
      code: input.code,
      method: input.request.method,
      route: input.request.route,
      topFrame,
    }),
    origin: "server",
    code: input.code,
    method: input.request.method,
    route: input.request.route,
    // D'un `INTERNAL_ERROR` no se'n desa el missatge: hi ha el codi i el primer
    // marc, i el text lliure és el pitjor lloc per a una dada personal (ADR 0019).
    message: input.code === "INTERNAL_ERROR" ? null : errorMessageOf(input.error),
    top_frame: topFrame,
    at,
  });

  const lastEventAt = MonitoringRepository.listIssueEvents(issue.id, 1)[0]?.at ?? null;
  if (shouldRecordEvent(at, lastEventAt)) {
    MonitoringRepository.addEvent({
      id: randomUUID(),
      issue_id: issue.id,
      at,
      request_id: input.request.requestId,
      user_id: input.request.userId,
      status_code: input.statusCode,
      stack: stackHeadOf(stack),
      context: eventContext(input.request),
    });
  }

  const alert = shouldAlert({
    created,
    at,
    previousLastSeen: previous?.last_seen ?? null,
    lastAlertAt: previous?.last_alert_at ?? null,
    previousStatus: previous?.status ?? null,
  });
  if (!alert) {
    return;
  }

  // Agrupació: a partir de cinc fingerprints nous en cinc minuts, l'avís és un
  // de sol (el motor d'alertes, al tick de 60 s, envia «allau d'errors nous»).
  // Així una tempesta no són cinc missatges ni cinc cops el xat.
  if (
    created &&
    MonitoringRepository.issuesSince(new Date(Date.parse(at) - 5 * 60_000).toISOString()).total >= 5
  ) {
    MonitoringRepository.markIssueAlerted(issue.id, at);
    return;
  }

  // L'avís surt després d'escriure a la BD i sense esperar-lo: un Telegram
  // caigut no pot canviar la resposta ni la petició.
  MonitoringRepository.markIssueAlerted(issue.id, at);
  void deps.notifier.notifyAdmins(
    alertText({ issue, requestId: input.request.requestId, reappeared: !created, at }),
  );
}
