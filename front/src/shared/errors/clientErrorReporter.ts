/**
 * Errors del navegador cap al backend: `POST /api/client-errors`.
 *
 * Captura el que React i el navegador deixen escapar —excepcions, promeses
 * rebutjades i errors de l'ErrorBoundary— i ho envia una sola vegada per
 * combinació (tipus + missatge + primer marc de la pila). L'enviament no
 * bloqueja mai: `sendBeacon` si hi és i `fetch` amb `keepalive` si no, sempre
 * amb el rebuig ignorat.
 *
 * No hi viatgen dades de la petició ni de l'usuari: missatge, pila, camí de la
 * SPA (sense query) i, si hi és, la versió del build.
 */

const ENDPOINT = "/api/client-errors";
const MAX_REPORTS = 20;
const MAX_MESSAGE = 300;
/** La mateixa xifra que el camp `stack` de `/api/client-errors` (back): si fos
 *  més gran, el backend rebutjaria el cos sencer per validació i es perdria
 *  l'error. */
const MAX_STACK = 1_200;

export type ClientErrorKind = "error" | "unhandledrejection" | "boundary";

export interface ClientErrorPayload {
  kind: ClientErrorKind;
  message: string;
  stack?: string;
  route?: string;
  app_version?: string;
}

const sent = new Set<string>();

/** Camí actual de la SPA, sense query ni fragment; `undefined` fora del navegador. */
function currentRoute(): string | undefined {
  return typeof location === "undefined" ? undefined : location.pathname;
}

/**
 * Converteix el que ha caigut al `catch` en un cos enviat. Torna `null` si no
 * hi ha res a dir (missatge buit): no s'envien peticions per soroll.
 */
export function buildClientErrorPayload(
  kind: ClientErrorKind,
  value: unknown,
  route: string | undefined = currentRoute(),
): ClientErrorPayload | null {
  const error =
    value instanceof Error
      ? value
      : new Error(typeof value === "string" ? value : "Error desconegut");

  const message = error.message.replace(/\s+/g, " ").trim().slice(0, MAX_MESSAGE);
  if (!message) {
    return null;
  }

  const payload: ClientErrorPayload = { kind, message };
  if (error.stack) {
    payload.stack = error.stack.slice(0, MAX_STACK);
  }
  if (route) {
    payload.route = route;
  }
  return payload;
}

/** Marc de V8: `    at fn (url:línia:columna)` o `    at url:línia:columna`. */
const V8_FRAME = /^at\s/;

/**
 * Marc de Gecko i WebKit: `fn@url:línia:columna`, amb el nom opcional.
 *
 * És la versió laxa de les de `back/src/services/sourceMaps.ts` (allà la URL ha
 * de ser absoluta, perquè se'n deriva el mapa) i de `topFrameOf`
 * (`back/src/services/monitoring.ts`): aquí només cal saber quina línia és el
 * marc. Si canvia la forma que escriu un navegador, cal tocar les tres.
 */
const GECKO_FRAME = /@\S+:\d+(?::\d+)?$/;

/**
 * Primer marc de la pila. No es pot agafar la segona línia a cegues: V8 hi posa
 * la capçalera `Error: missatge` i el marc és a la segona, però Gecko (Firefox i
 * Safari) no posa capçalera i el primer marc ja és la primera línia. Per això es
 * busca primer un marc de V8 i només després un de Gecko (el mateix ordre que
 * `topFrameOf` del back): la capçalera pot acabar en `@` i `:port`
 * (`Error: contacta amb ops@example.com:443`) i passaria pel de Gecko, que se
 * quedaria el lloc del marc de debò. Si no n'hi ha cap, la primera línia.
 */
function firstFrameOf(stack: string | undefined): string {
  const lines = (stack ?? "").split("\n").map((line) => line.trim());
  const frame =
    lines.find((line) => V8_FRAME.test(line)) ?? lines.find((line) => GECKO_FRAME.test(line));
  return frame ?? lines[0] ?? "";
}

/** Clau d'agrupació: el mateix error en bucle és una entrada, no vint. */
function keyOf(payload: ClientErrorPayload): string {
  return `${payload.kind}|${payload.message}|${firstFrameOf(payload.stack)}`;
}

/** Envia el cos sense esperar resposta ni deixar que res trenqui la pàgina. */
function send(payload: ClientErrorPayload): void {
  const body = JSON.stringify(payload);

  try {
    if (typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function") {
      navigator.sendBeacon(ENDPOINT, new Blob([body], { type: "application/json" }));
      return;
    }
    void fetch(ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
      keepalive: true,
    }).catch(() => {});
  } catch {
    // Informar d'un error no pot ser un error nou.
  }
}

/**
 * Apunta un error del navegador. És idempotent per combinació i s'atura al
 * cap de 20 enviaments per càrrega de pàgina.
 */
export function reportClientError(kind: ClientErrorKind, value: unknown, route?: string): void {
  if (sent.size >= MAX_REPORTS) {
    return;
  }

  const payload = buildClientErrorPayload(kind, value, route);
  if (!payload) {
    return;
  }

  const key = keyOf(payload);
  if (sent.has(key)) {
    return;
  }
  sent.add(key);
  send(payload);
}

/** Oblida el que ja s'ha enviat (només per als tests). */
export function resetClientErrorReporting(): void {
  sent.clear();
}

/** Soroll conegut que no diu res de l'aplicació. */
function isNoise(value: unknown): boolean {
  const error = value instanceof Error ? value : null;
  if (error?.name === "AbortError") {
    return true;
  }
  const message = error?.message ?? (typeof value === "string" ? value : "");
  return /ResizeObserver loop|Script error\.?$/.test(message);
}

/**
 * Enganxa els dos canals del navegador (`error` i `unhandledrejection`). Es
 * crida una sola vegada, abans de muntar React (`main.tsx`). El tercer tipus,
 * els errors de render, no arriba mai aquí: els envia `AppErrorBoundary` des de
 * `componentDidCatch` amb `reportClientError("boundary", error)`.
 */
export function installClientErrorReporting(): void {
  window.addEventListener("error", (event) => {
    if (isNoise(event.error ?? event.message)) {
      return;
    }
    reportClientError("error", event.error ?? event.message);
  });

  window.addEventListener("unhandledrejection", (event) => {
    if (isNoise(event.reason)) {
      return;
    }
    reportClientError("unhandledrejection", event.reason);
  });
}
