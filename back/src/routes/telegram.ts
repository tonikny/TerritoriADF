import type { FastifyInstance } from "fastify";

import { registerTelegramBotRoutes } from "./telegram/bot.js";
import { registerTelegramLinkRoutes } from "./telegram/link.js";
import { registerTelegramTestRoutes } from "./telegram/test.js";

/**
 * Rutes de Telegram per ADF.
 *
 * Autorització declarativa: `manage_telegram` (admin i coordinador) i abast ADF
 * sobre l'`:id` de la ruta; el handler no comprova rols. El guard i el que
 * comparteixen són a `routes/telegram/shared.ts`.
 *
 * El cos viu partit a `routes/telegram/` (`bot`, `link` i `test`).
 */
export function registerTelegramRoutes(app: FastifyInstance): void {
  registerTelegramBotRoutes(app);
  registerTelegramLinkRoutes(app);
  registerTelegramTestRoutes(app);
}
