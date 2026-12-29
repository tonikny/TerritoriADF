// Regles que miren el tràfic de l'API, els errors i MQTT. Les del host viuen a
// `rulesHost.ts`; l'ordre d'aquest array és l'ordre de l'avís quan n'hi ha més
// d'un al mateix tick.
import { panelUrl } from "../monitoring.js";
import { escapeHtml, intText, occurrencesText, rateText, sinceText } from "./text.js";
import type { Rule } from "./types.js";

const MQTT_WINDOW = { from: 7 * 60, to: 21 * 60 };

export const CORE_RULES: readonly Rule[] = [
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
    // backend, perquè un front trencat i una API trencada no es diagnostiquen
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
    // El límit de 50 MB és el d'un document de Telegram (ADR 0011). Els adjunts
    // viuen fora de la BD (ADR 0041), però la còpia local i el creixement del
    // volum es miren junts: a partir de 40 MB convé esborrar adjunts vells.
    key: "storage_near_limit",
    level: "P2",
    ticks: 1,
    high: 40,
    low: 35,
    value: (s) => (s.storageBytes === null ? null : s.storageBytes / (1024 * 1024)),
    fire: (mb) =>
      [
        "🟠 P2 · Les dades s'acosten al límit de Telegram",
        `Valor: ${mb.toFixed(1).replace(".", ",")} MB de dades (llindar 40 MB; límit de Telegram 50 MB)`,
        `Panell: ${escapeHtml(panelUrl())}`,
        "Què mirar: els adjunts dels comunicats i la mida de la BD; esborra adjunts vells o mou-los fora",
      ].join("\n"),
  },
];
