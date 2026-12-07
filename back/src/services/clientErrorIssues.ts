// Errors del navegador cap a `monitoring_issues`, amb origen `client`.
//
// Comparteix taula i agrupació amb els errors del backend (un fingerprint per
// fila, un event complet cada cinc minuts), però no el canal d'avís: aquí no
// s'envia Telegram per fingerprint nou. Els errors del navegador tenen la seva
// pròpia regla al motor d'alertes (`client_errors`), que mira quants n'hi ha
// hagut en cinc minuts i no si el fingerprint concret és nou.
import { randomUUID } from "node:crypto";

import { MonitoringRepository } from "../db/repositories/monitoringRepository.js";
import { config } from "../utils/config.js";
import { logger } from "../utils/logger.js";
import { redactText } from "../utils/privacy.js";
import type { ClientErrorKind } from "./clientErrors.js";
import { enqueueClientErrorJob } from "./clientErrorQueue.js";
import { defaultDeps, type ServiceDeps } from "./deps.js";
import { shouldRecordEvent, topFrameOf } from "./monitoring.js";
import { allowedHosts, symbolicateStack } from "./sourceMaps.js";

/** La pila desada: prou per veure el camí del codi, sense omplir la BD. */
export const CLIENT_STACK_MAX = 2_000;

/** Mètode fictici de les files del navegador: no hi ha petició HTTP darrere. */
export const CLIENT_METHOD = "PAGE";

/** Ruta quan el navegador no n'ha sabut dir cap. */
export const UNKNOWN_ROUTE = "(desconeguda)";

const CLIENT_CODES: Record<ClientErrorKind, string> = {
  error: "CLIENT_ERROR",
  unhandledrejection: "CLIENT_UNHANDLED_REJECTION",
  boundary: "CLIENT_RENDER_ERROR",
};

export interface NewClientError {
  kind: ClientErrorKind;
  message: string;
  stack: string | null;
  route: string | null;
  requestId: string;
}

export interface RecordClientErrorOptions {
  /**
   * `false` desa la pila tal com ha arribat, sense demanar cap mapa. És el camí
   * de la cua plena: val més una pila minificada que una fila perduda.
   */
  symbolicate?: boolean;
}

/**
 * Fingerprint d'un error del navegador: origen, tipus i camí de la SPA, amb el
 * primer marc (ja traduït, sense `:línia:columna`). El mateix escriptura en un
 * desplegament nou no obre una fila nova.
 */
export function clientFingerprint(input: {
  kind: ClientErrorKind;
  route: string;
  topFrame: string | null;
}): string {
  return ["client", input.kind, input.route, input.topFrame ?? "-"].join("|");
}

/**
 * Pila llegible a partir de la minificada. Si els mapes no hi són (dev, un
 * build sense mapes o una xarxa caiguda) es desa la pila tal com ha arribat.
 */
async function readableStack(stack: string): Promise<string> {
  try {
    return await symbolicateStack(stack, { hosts: allowedHosts(config.BASE_DOMAIN_URL) });
  } catch {
    return stack;
  }
}

/**
 * Apunta un error del navegador: agrupa pel fingerprint, incrementa el comptador
 * i desa un event complet cada cinc minuts. No envia cap avís immediat: la regla
 * `client_errors` del motor és qui decideix si sona.
 */
export async function recordClientError(
  input: NewClientError,
  deps: ServiceDeps = defaultDeps,
  options: RecordClientErrorOptions = {},
): Promise<void> {
  const at = deps.clock.nowIso();
  const route = input.route ?? UNKNOWN_ROUTE;
  const stack = input.stack
    ? options.symbolicate === false
      ? input.stack.slice(0, CLIENT_STACK_MAX)
      : await readableStack(input.stack)
    : null;
  const topFrame = topFrameOf(stack ?? undefined);

  const { issue } = MonitoringRepository.recordIssue({
    fingerprint: clientFingerprint({ kind: input.kind, route, topFrame }),
    origin: "client",
    code: CLIENT_CODES[input.kind],
    method: CLIENT_METHOD,
    route,
    // El text ve del navegador i pot portar el que l'usuari ha escrit: s'hi
    // apliquen les mateixes regles de redacció que al costat del servidor.
    message: redactText(input.message, 300),
    top_frame: topFrame,
    at,
  });

  const lastEventAt = MonitoringRepository.listIssueEvents(issue.id, 1)[0]?.at ?? null;
  if (shouldRecordEvent(at, lastEventAt)) {
    MonitoringRepository.addEvent({
      id: randomUUID(),
      issue_id: issue.id,
      at,
      request_id: input.requestId,
      // El navegador pot no tenir sessió (pantalla de login): no hi ha usuari.
      user_id: null,
      // No hi ha resposta HTTP darrere d'un error del navegador.
      status_code: 0,
      stack: stack ? stack.slice(0, CLIENT_STACK_MAX) : null,
      context: {},
    });
  }
}

/**
 * Encaixa l'error a la cua i torna de seguida: el 204 no espera la traducció de
 * la pila. Si la cua és plena, el desa sense traduir (barat i sense perdre la
 * fila) i torna `false`, perquè qui crida ho pugui deixar al log.
 */
export function enqueueClientError(
  input: NewClientError,
  deps: ServiceDeps = defaultDeps,
): boolean {
  const queued = enqueueClientErrorJob(async () => {
    try {
      await recordClientError(input, deps);
    } catch (err) {
      // Desar l'error és un extra: si falla, la resposta ja s'ha enviat.
      logger.warn({ err, kind: input.kind }, "No s'ha pogut desar l'error del navegador");
    }
  });

  if (queued) {
    return true;
  }

  void recordClientError(input, deps, { symbolicate: false }).catch((err: unknown) => {
    logger.warn({ err, kind: input.kind }, "No s'ha pogut desar l'error del navegador");
  });
  return false;
}
