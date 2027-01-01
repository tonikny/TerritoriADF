// Matriu de permisos compartida: rol → capacitats.
//
// És l'única font de veritat: el backend l'aplica als guards
// (`plugins/authorize.ts`) i el frontend la rep per `/api/auth/me` i la consulta
// amb `can()`. Per canviar permisos només cal tocar aquest fitxer.

/** Rols de l'aplicació: font única per a la matriu, els esquemes Zod i la BD. */
export const ROLES = ["admin", "coordinador", "voluntari"] as const;

export type Role = (typeof ROLES)[number];

/**
 * Rols de federació: són additius al rol propi de l'usuari i no substitueixen
 * cap dels rols principals. De moment n'hi ha un de sol.
 */
export const FEDERATION_ROLES = ["federacio"] as const;
export type FederationRole = (typeof FEDERATION_ROLES)[number];

/** Capacitats de l'aplicació. Els identificadors es queden en anglès. */
const PERMISSIONS = [
  "create_hydrant",
  "edit_hydrant",
  "delete_hydrant",
  "sync_osm",
  "view_sync_status",
  "view_osm_link",
  "view_own_adf_positions",
  "view_shared_positions",
  "view_all_positions",
  "manage_own_adf_sharing",
  "manage_telegram",
  "manage_users",
  "manage_all_users",
  "manage_adfs",
  "create_incidencia",
  "export_list_pdf",
  "view_monitoring",
  "choose_map_engine",
  "view_agenda",
  "manage_agenda",
  "manage_federations",
  "manage_federation_announcements",
  "manage_federation_agenda",
  "view_punts_interes",
  "create_punt_interes",
  "edit_punt_interes",
  "delete_punt_interes",
  "delete_any_punt_interes",
  "publish_punt_interes",
] as const;

export type Permission = (typeof PERMISSIONS)[number];

const ALL: Permission[] = [...PERMISSIONS];

/** Capacitats additives de cada rol de federació. */
export const FEDERATION_ROLE_PERMISSIONS: Record<FederationRole, readonly Permission[]> = {
  federacio: ["manage_federation_announcements", "manage_federation_agenda"],
};

export const ROLE_PERMISSIONS: Record<Role, readonly Permission[]> = {
  admin: ALL,
  coordinador: [
    "create_hydrant",
    "edit_hydrant",
    "delete_hydrant",
    "view_own_adf_positions",
    "view_shared_positions",
    "manage_own_adf_sharing",
    "manage_telegram",
    "manage_users",
    "create_incidencia",
    "export_list_pdf",
    "view_agenda",
    "manage_agenda",
    "view_punts_interes",
    "create_punt_interes",
    "edit_punt_interes",
    "delete_punt_interes",
    "delete_any_punt_interes",
    "publish_punt_interes",
  ],
  voluntari: [
    "create_hydrant",
    "edit_hydrant",
    "view_own_adf_positions",
    "create_incidencia",
    "view_agenda",
    "view_punts_interes",
    "create_punt_interes",
    "edit_punt_interes",
    "delete_punt_interes",
  ],
};

/**
 * Capacitats d'un rol. Un rol fora de la matriu (dada antiga o typo a la BD)
 * retorna una llista buida: el cridador decideix si ho ha de logar.
 */
export function permissionsFor(role: string): Permission[] {
  const perms = ROLE_PERMISSIONS[role as Role];
  return perms ? [...perms] : [];
}

/**
 * Capacitats d'un rol de federació. Un valor desconegut o buit no afegeix res.
 */
export function federationPermissionsFor(role: string | null | undefined): Permission[] {
  if (!role) {
    return [];
  }
  const perms = FEDERATION_ROLE_PERMISSIONS[role as FederationRole];
  return perms ? [...perms] : [];
}

/**
 * Capacitats efectives: les del rol propi més les additives del rol de
 * federació. Els permisos repetits queden una sola vegada.
 */
export function effectivePermissions(role: string, federationRole?: string | null): Permission[] {
  return [...new Set([...permissionsFor(role), ...federationPermissionsFor(federationRole)])];
}

/** Comprovació puntual per a regles que depenen de dades (p. ex. l'usuari objectiu). */
export function hasPermission(role: string, permission: Permission): boolean {
  return permissionsFor(role).includes(permission);
}

/**
 * Comprovació per al client: les capacitats arriben de `/api/auth/me`, així que
 * la UI no ha de comparar literals de text lliure. Com que el paràmetre és
 * `Permission`, un identificador inexistent falla al typecheck.
 */
export function can(
  permissions: readonly string[] | null | undefined,
  permission: Permission,
): boolean {
  return (permissions ?? []).includes(permission);
}
