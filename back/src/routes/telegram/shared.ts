import { AdfsRepository } from "../../db/repositories/adfsRepository.js";
import { requireAdfScope, requireAuth, requirePermission } from "../../plugins/authorize.js";

/** El codi de vinculació viu 15 minuts: prou per obrir Telegram i enganxar-lo. */
export const LINK_TTL_MS = 15 * 60 * 1000;

/** Format d'un token de BotFather (`<bot_id>:<secret>`). */
export const TOKEN_PATTERN = /^\d{6,}:[A-Za-z0-9_-]{30,}$/;

export function adfExists(adfId: number): boolean {
  return AdfsRepository.exists(adfId);
}

/**
 * Autorització declarativa: `manage_telegram` (admin i coordinador) i abast ADF
 * sobre l'`:id` de la ruta; el handler no comprova rols.
 */
export const manage = [
  requireAuth,
  requirePermission("manage_telegram"),
  requireAdfScope([{ from: "params", key: "id" }]),
];

/**
 * Lectura de l'estat: qualsevol membre de l'ADF (i l'admin) pot veure si té
 * Telegram i a quin grup arriben els avisos. Només les mutacions demanen
 * `manage_telegram`.
 */
export const read = [requireAuth, requireAdfScope([{ from: "params", key: "id" }])];

/** El mateix avís quan el token no es pot desxifrar, a l'enllaç i a la prova. */
export const TOKEN_UNREADABLE =
  "El token del bot no es pot desxifrar. Enganxa'l de nou a «Introdueix el token»: el grup es mantindrà vinculat.";
