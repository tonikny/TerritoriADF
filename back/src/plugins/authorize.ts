import type { FastifyRequest } from "fastify";

import { AdfsRepository } from "../db/repositories/adfsRepository.js";
import { UsersRepository } from "../db/repositories/usersRepository.js";
import { BadRequestError, ForbiddenError, UnauthorizedError } from "../errors.js";
import { effectivePermissions, hasPermission, type Permission } from "../permissions.js";
import { adfIdFromUsername } from "../utils/identifiers.js";

/**
 * D'on surt l'ADF a la qual apunta una petició. Es declara per ruta, així que
 * l'abast ADF ja no depèn de com es digui el path.
 */
export type AdfSource = { from: "query" | "body" | "params"; key: string };

/** `?adf=ID` (la convenció de la majoria d'endpoints). */
export const ADF_FROM_QUERY: readonly AdfSource[] = [{ from: "query", key: "adf" }];

/** `{ adf_id }` al cos (creació d'incidències, push d'OSM...). */
export const ADF_FROM_BODY: readonly AdfSource[] = [{ from: "body", key: "adf_id" }];

/** Les dues formes alhora, per a rutes que admeten qualsevol de les dues. */
export const ADF_FROM_QUERY_OR_BODY: readonly AdfSource[] = [...ADF_FROM_QUERY, ...ADF_FROM_BODY];

const SESSION_EXPIRED = "Sessió caducada o no vàlida";
const PERMISSION_DENIED = "No tens permisos per realitzar aquesta acció";
const ADF_FORBIDDEN = "No tens permisos per editar aquesta ADF";
const ADF_NOT_IDENTIFIED = "No s'ha pogut identificar l'ADF";
const FEDERATION_FORBIDDEN = "No tens permisos per accedir a aquesta federació";
const USER_FORBIDDEN = "No tens permisos per gestionar aquest usuari";
const ADMIN_USER_FORBIDDEN = "Només l'administrador pot gestionar administradors";
const SELF_FORBIDDEN = "No et pots modificar a tu mateix";

/**
 * Els guards llancen `AppError` amb el codi del cas: `plugins/errors.ts` és
 * l'únic lloc que tradueix error → resposta HTTP.
 */
function requireUser(request: FastifyRequest) {
  const user = request.authUser;
  if (!user) {
    throw new UnauthorizedError(SESSION_EXPIRED, "SESSION_EXPIRED");
  }
  return user;
}

/** Capacitat que només té l'admin: abast global sobre usuaris i rols privilegiats. */
const GLOBAL_USERS: Permission = "manage_all_users";

/** preHandler: la ruta exigeix sessió. */
export async function requireAuth(request: FastifyRequest): Promise<void> {
  requireUser(request);
}

/**
 * preHandler: la ruta exigeix una capacitat de la matriu de permisos
 * (`back/src/permissions.ts`). S'ha de combinar amb `requireAuth` o declarar
 * `auth: true` a la ruta.
 */
export function requirePermission(
  permission: Permission,
): (request: FastifyRequest) => Promise<void> {
  return async (request) => {
    const user = requireUser(request);
    if (!effectivePermissions(user.role, user.federation_role).includes(permission)) {
      throw new ForbiddenError(PERMISSION_DENIED);
    }
  };
}

/**
 * preHandler: la ruta exigeix una de les capacitats indicades. Serveix per a
 * rutes que admeten tant el rol propi com el rol de federació (p. ex. editar
 * un esdeveniment de federació o un de l'ADF); el handler acaba de resoldre
 * quin cas és.
 */
export function requireAnyPermission(
  permissions: readonly Permission[],
): (request: FastifyRequest) => Promise<void> {
  return async (request) => {
    const user = requireUser(request);
    const effective = effectivePermissions(user.role, user.federation_role);
    if (!permissions.some((permission) => effective.includes(permission))) {
      throw new ForbiddenError(PERMISSION_DENIED);
    }
  };
}

/**
 * preHandler: abast sobre l'usuari objectiu d'`/api/users/:id`.
 *
 * Amb `manage_all_users` (només admin) no s'hi oposa. La resta només pot tocar
 * usuaris de la seva ADF, mai administradors, i amb `denySelf` tampoc a si mateix.
 * Si l'usuari objectiu no existeix, deixa passar: el handler respon 404.
 */
export function requireTargetUserScope(
  options: { denySelf?: boolean } = {},
): (request: FastifyRequest) => Promise<void> {
  return async (request) => {
    const user = requireUser(request);
    if (hasPermission(user.role, GLOBAL_USERS)) {
      return;
    }

    const targetId = (request.params as { id?: string } | undefined)?.id;
    if (!targetId) {
      return;
    }

    const target = UsersRepository.findScopeById(targetId);
    if (!target) {
      return;
    }

    if (options.denySelf && target.id === user.id) {
      throw new ForbiddenError(SELF_FORBIDDEN);
    }
    if (target.role === "admin") {
      throw new ForbiddenError(ADMIN_USER_FORBIDDEN);
    }
    if (user.adf_id === null || target.adf_id !== user.adf_id) {
      throw new ForbiddenError(USER_FORBIDDEN);
    }
  };
}

/**
 * preHandler: si el cos porta `username`, l'ADF del prefix ha de ser la pròpia
 * (l'admin, amb `manage_all_users`, pot qualsevol). Un format invàlid no es
 * rebutja aquí: ho fa el handler amb 400.
 */
export async function requireUsernameAdfScope(request: FastifyRequest): Promise<void> {
  const user = requireUser(request);
  if (hasPermission(user.role, GLOBAL_USERS)) {
    return;
  }

  // El format del username ja el valida l'esquema Zod de la ruta.
  const username = (request.body as { username?: unknown } | undefined)?.username;
  if (typeof username !== "string") {
    return;
  }

  if (user.adf_id === null || adfIdFromUsername(username) !== user.adf_id) {
    throw new ForbiddenError(USER_FORBIDDEN);
  }
}

/**
 * preHandler: només qui té la capacitat pot assignar el valor indicat al cos
 * (p. ex. `role: "admin"` a `/api/users`, que demana `manage_all_users`).
 */
export function requireBodyRolePermission(
  permission: Permission,
  key = "role",
): (request: FastifyRequest) => Promise<void> {
  return async (request) => {
    const user = requireUser(request);

    const body = request.body as Record<string, unknown> | undefined;
    if (body?.[key] !== "admin") {
      return;
    }
    if (!hasPermission(user.role, permission)) {
      throw new ForbiddenError(ADMIN_USER_FORBIDDEN);
    }
  };
}

/**
 * preHandler: la capacitat depèn del cos de la petició (p. ex. l'acció
 * notificada a `/api/sendToTelegram`). `resolve` retorna `null` per no exigir-ne cap.
 */
export function requireComputedPermission(
  resolve: (request: FastifyRequest) => Permission | null,
): (request: FastifyRequest) => Promise<void> {
  return async (request) => {
    const permission = resolve(request);
    if (!permission) {
      return;
    }

    const user = requireUser(request);
    if (!effectivePermissions(user.role, user.federation_role).includes(permission)) {
      throw new ForbiddenError(PERMISSION_DENIED);
    }
  };
}

function readSource(request: FastifyRequest, source: AdfSource): unknown {
  const container = request[source.from] as Record<string, unknown> | undefined;
  return container?.[source.key];
}

/**
 * preHandler: un usuari lligat a una ADF només pot mutar dades de la seva
 * (l'admin té abast global).
 *
 * El guard no deixa passar el que no entén: un valor no numèric és sempre 400
 * `ADF_NOT_IDENTIFIED`. L'ADF és opcional per defecte perquè hi ha rutes que la
 * dedueixen de la sessió o de l'usuari objectiu; les que no poden funcionar
 * sense declaren `{ required: true }` i reben el 400 del guard.
 */
export function requireAdfScope(
  sources: readonly AdfSource[] = ADF_FROM_QUERY_OR_BODY,
  options: { required?: boolean } = {},
): (request: FastifyRequest) => Promise<void> {
  return async (request) => {
    const user = request.authUser;
    if (!user) {
      return;
    }

    const raw = sources
      .map((source) => readSource(request, source))
      .find((value) => value !== undefined && value !== null && value !== "");

    if (raw === undefined) {
      if (options.required) {
        throw new BadRequestError(ADF_NOT_IDENTIFIED, "ADF_NOT_IDENTIFIED");
      }
      return;
    }

    const targetAdfId = Number(raw);
    if (!Number.isFinite(targetAdfId)) {
      throw new BadRequestError(ADF_NOT_IDENTIFIED, "ADF_NOT_IDENTIFIED");
    }

    if (user.role === "admin") {
      return;
    }

    if (user.adf_id !== targetAdfId) {
      throw new ForbiddenError(ADF_FORBIDDEN, "ADF_FORBIDDEN");
    }
  };
}

/**
 * preHandler: una lectura amb abast ADF que també admet el rol de federació
 * sobre les ADFs de la seva federació. Només és per a lectures: les mutacions
 * continuen passant per `requireAdfScope` i no poden tocar una altra ADF.
 */
export function requireFederationAdfScope(
  sources: readonly AdfSource[] = ADF_FROM_QUERY_OR_BODY,
  options: { required?: boolean } = {},
): (request: FastifyRequest) => Promise<void> {
  return async (request) => {
    const user = request.authUser;
    if (!user) {
      return;
    }

    const raw = sources
      .map((source) => readSource(request, source))
      .find((value) => value !== undefined && value !== null && value !== "");

    if (raw === undefined) {
      if (options.required) {
        throw new BadRequestError(ADF_NOT_IDENTIFIED, "ADF_NOT_IDENTIFIED");
      }
      return;
    }

    const targetAdfId = Number(raw);
    if (!Number.isFinite(targetAdfId)) {
      throw new BadRequestError(ADF_NOT_IDENTIFIED, "ADF_NOT_IDENTIFIED");
    }

    if (user.role === "admin" || user.adf_id === targetAdfId) {
      return;
    }

    if (
      user.federation_role === "federacio" &&
      user.federation_id !== null &&
      AdfsRepository.findFederationId(targetAdfId) === user.federation_id
    ) {
      return;
    }

    throw new ForbiddenError(ADF_FORBIDDEN, "ADF_FORBIDDEN");
  };
}

/**
 * preHandler: la ruta treballa sobre la federació de `params.id`. L'admin hi
 * passa sempre; un usuari només si és de la mateixa federació. Amb
 * `memberOnly` també ha de tenir el rol de federació (per a les mutacions).
 */
export function requireFederationScope(
  options: { memberOnly?: boolean } = {},
): (request: FastifyRequest) => Promise<void> {
  return async (request) => {
    const user = requireUser(request);
    const raw = (request.params as { id?: unknown } | undefined)?.id;
    const federationId = Number(raw);
    if (!Number.isInteger(federationId) || federationId <= 0) {
      throw new BadRequestError("Federació no identificada", "BAD_REQUEST");
    }
    if (user.role === "admin") {
      return;
    }
    const roleOk = !options.memberOnly || user.federation_role === "federacio";
    if (user.federation_id === federationId && roleOk) {
      return;
    }
    throw new ForbiddenError(FEDERATION_FORBIDDEN, "FEDERATION_FORBIDDEN");
  };
}
