/**
 * Usuari exposat al client per `POST /api/auth/login` i `GET /api/auth/me`.
 *
 * Els permisos es deriven del rol al backend (`back/src/permissions.ts`); mai
 * no vénen de la BD.
 */
import type { FederationRole, Permission } from "./permissions.js";

export interface SessionUser {
  id: string;
  username: string;
  adf_id: number | null;
  role: string;
  /** Federació de l'ADF o de la pertinença pròpia; `null` si no n'hi ha. */
  federation_id: number | null;
  /** Nom de la federació; `null` si no en té cap. */
  federation_nom: string | null;
  /** Rol additiu de federació; `null` si l'usuari no en té. */
  federation_role: FederationRole | null;
  mqtt_enabled: boolean;
  permissions: Permission[];
}

/** Resposta de `POST /api/auth/login` i `GET /api/auth/me`. */
export interface SessionResponse {
  user: SessionUser;
}

/** Fila de `GET /api/users`: camps públics de la taula `users`. */
export interface ManagedUser {
  id: string;
  username: string;
  adf_id: number | null;
  role: string | null;
  /** Nom de la federació de la seva ADF; `null` si no en té cap. */
  federation_nom: string | null;
  created_at: string | null;
}

/** Resposta de `POST /api/users/:id/access-link`. */
export interface AccessLink {
  id: string;
  username: string;
  /** El token en clar només surt en aquesta resposta. */
  access_url: string;
  access_expires_at: string;
}

/** Resposta de `POST /api/users`: l'usuari creat amb el seu enllaç d'accés. */
export interface CreatedUser extends ManagedUser {
  access_url: string;
  access_expires_at: string;
}
