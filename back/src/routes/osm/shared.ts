import { z } from "zod";

import {
  ADF_FROM_BODY,
  requireAdfScope,
  requireAuth,
  requirePermission,
} from "../../plugins/authorize.js";

/**
 * Esquemes i guards que comparteixen les rutes d'OSM.
 *
 * `sync_osm` és només d'admin i s'hi queda (ADR 0006 i 0013): cap coordinador fa
 * operacions amb OSM, i per això les rutes per ID no declaren abast ADF. Si la
 * matriu canviés, es revisaria tot de nou.
 */

/**
 * `adf_id` opcional. `z.coerce` accepta el número o el text que envia un client
 * antic, però rebutja el que no és un enter positiu (`"abc"` → 400) en lloc de
 * deixar arribar un `NaN` als serveis.
 */
const adfIdValue = z.coerce.number().int().positive().optional();

export const adfBodySchema = z.object({ adf_id: adfIdValue }).optional();
export const idsBodySchema = z.object({ ids: z.array(z.string()).optional() }).optional();
export const idBodySchema = z.object({ id: z.string().optional() }).optional();
export const pendingQuerySchema = z.object({ adf: z.coerce.number().int().positive().optional() });
export const idParamsSchema = z.object({ id: z.string() });
export const purgeBodySchema = z
  .object({ adf_id: adfIdValue, ids: z.array(z.string()).optional() })
  .optional();

/** Consultar l'estat només demana veure'l; publicar demana `sync_osm`. */
export const VIEW_SYNC = [requireAuth, requirePermission("view_sync_status")];

export const MANAGE_SYNC = [requireAuth, requirePermission("sync_osm")];
export const MANAGE_SYNC_OWN_ADF = [
  requireAuth,
  requirePermission("sync_osm"),
  requireAdfScope(ADF_FROM_BODY),
];
