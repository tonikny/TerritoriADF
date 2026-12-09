import {
  ADF_FROM_BODY,
  requireAdfScope,
  requireAuth,
  requirePermission,
} from "../../plugins/authorize.js";

/**
 * Guards de les rutes d'OSM.
 *
 * `sync_osm` és només d'admin i s'hi queda (ADR 0006 i 0013): cap coordinador fa
 * operacions amb OSM, i per això les rutes per ID no declaren abast ADF. Si la
 * matriu canviés, es revisaria tot de nou.
 */
export const VIEW_SYNC = [requireAuth, requirePermission("view_sync_status")];

export const MANAGE_SYNC = [requireAuth, requirePermission("sync_osm")];
export const MANAGE_SYNC_OWN_ADF = [
  requireAuth,
  requirePermission("sync_osm"),
  requireAdfScope(ADF_FROM_BODY),
];
