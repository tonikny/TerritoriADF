// Rastre dels accessos a `access_events`: qui ha entrat, quan, des d'on i amb
// quin resultat. Mai la contrasenya, el hash ni el JWT.
//
// El registre no pot fer fallar el login: `recordAccess()` empassa el seu propi
// error i el deixa al log, com el `Notifier` de `ports.ts`.
import type { AccessEventKind, AccessEventResult } from "@territoriadf/contracts/monitoring";

import { MonitoringRepository } from "../db/repositories/monitoringRepository.js";
import { logger } from "../utils/logger.js";
import { defaultDeps, type ServiceDeps } from "./deps.js";

const log = logger.child({ module: "monitoring", operation: "access" });

/** `user_agent` truncat: una capçalera enorme no ha de créixer la taula. */
export const USER_AGENT_MAX = 200;

/**
 * El que la ruta sap de la petició. És una forma estructural (no `FastifyRequest`)
 * perquè el servei no depengui del framework i un test el pugui passar a mà.
 */
export interface AccessRequestInfo {
  id: string;
  ip: string;
  headers: Record<string, string | string[] | undefined>;
}

export interface AccessEventInput {
  kind: AccessEventKind;
  result: AccessEventResult;
  /** `null` quan l'usuari no existeix (un login fallit) o la petició és anònima. */
  userId?: string | null;
  /** Tal com s'ha escrit al formulari: pot ser un usuari inexistent i serveix per auditar. */
  username?: string | null;
}

function userAgentOf(request: AccessRequestInfo): string | null {
  const raw = request.headers["user-agent"];
  const value = Array.isArray(raw) ? raw[0] : raw;
  return value ? value.slice(0, USER_AGENT_MAX) : null;
}

/**
 * Desar un accés a `access_events`.
 *
 * L'«ara» surt del port `Clock`, com la resta de serveis de mutació, i el
 * `requestId` és el que creua l'event amb el log del backend.
 */
export function recordAccess(
  request: AccessRequestInfo,
  event: AccessEventInput,
  deps: ServiceDeps = defaultDeps,
): void {
  try {
    MonitoringRepository.recordAccess({
      at: deps.clock.nowIso(),
      kind: event.kind,
      result: event.result,
      user_id: event.userId ?? null,
      username: event.username ?? null,
      ip: request.ip,
      user_agent: userAgentOf(request),
      request_id: request.id,
    });
  } catch (err) {
    log.error({ err, kind: event.kind }, "No s'ha pogut registrar l'accés");
  }
}
