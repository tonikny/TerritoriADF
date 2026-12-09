import { randomBytes } from "node:crypto";
import { z } from "zod";

import { AdfsRepository } from "../../db/repositories/adfsRepository.js";
import { requireAdfScope, requireAuth, requirePermission } from "../../plugins/authorize.js";

/** El codi de vinculació viu 15 minuts: prou per obrir Telegram i enganxar-lo. */
export const LINK_TTL_MS = 15 * 60 * 1000;

/** Format d'un token de BotFather (`<bot_id>:<secret>`). */
export const TOKEN_PATTERN = /^\d{6,}:[A-Za-z0-9_-]{30,}$/;

export function newId() {
  return randomBytes(16).toString("hex");
}

export function adfExists(adfId: number): boolean {
  return AdfsRepository.exists(adfId);
}

/** El token arriba com a text; es valida al handler per conservar els missatges. */
export const registerBodySchema = z.object({ token: z.unknown().optional() }).optional();
export const testBodySchema = z.object({ message: z.string().optional() }).optional();

/**
 * Autorització declarativa: `manage_telegram` (admin i coordinador) i abast ADF
 * sobre l'`:id` de la ruta; el handler no comprova rols.
 */
export const manage = [
  requireAuth,
  requirePermission("manage_telegram"),
  requireAdfScope([{ from: "params", key: "id" }]),
];

/** Els dos missatges que comparteixen l'enllaç i la prova quan el token no es llegeix. */
export const TOKEN_UNREADABLE =
  "El token del bot no es pot desxifrar. Enganxa'l de nou a «Introdueix el token»: el grup es mantindrà vinculat.";
