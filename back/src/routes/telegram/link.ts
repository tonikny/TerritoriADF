import type { TelegramLinkResponse } from "@territoriadf/contracts/telegram";
import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { randomBytes } from "node:crypto";

import {
  TelegramBotsRepository,
  TelegramLinksRepository,
} from "../../db/repositories/telegramRepository.js";
import { sha256hex } from "../../services/telegramService.js";
import { decrypt } from "../../utils/crypto.js";
import { adfIdParamsSchema } from "../../utils/identifiers.js";
import { adfExists, LINK_TTL_MS, manage, newId, TOKEN_UNREADABLE } from "./shared.js";

/** Vincular el grup del bot a l'ADF amb un enllaç `startgroup` d'un sol ús. */
export function registerTelegramLinkRoutes(app: FastifyInstance): void {
  const typed = app.withTypeProvider<ZodTypeProvider>();

  // POST /api/adfs/:id/telegram/link — genera deep link startgroup d'un sol ús.
  typed.post(
    "/api/adfs/:id/telegram/link",
    {
      preHandler: manage,
      schema: {
        tags: ["telegram"],
        summary: "Genera un enllaç d'un sol ús per vincular el grup",
        params: adfIdParamsSchema,
      },
    },
    async (request, reply) => {
      const adfId = request.params.id;
      if (!adfExists(adfId)) {
        return reply.code(404).send({ error: "ADF no trobada" });
      }
      const bot = TelegramBotsRepository.findByAdf(adfId);
      if (!bot) {
        return reply.code(400).send({ error: "Primer configura el bot a l'apartat anterior" });
      }
      const token = bot.token_enc ? decrypt(bot.token_enc) : null;
      if (!token) {
        return reply.code(400).send({ error: TOKEN_UNREADABLE });
      }

      const code = randomBytes(24).toString("base64url");
      const expiresAt = new Date(Date.now() + LINK_TTL_MS).toISOString();

      // Només una sol·licitud pendent per bot: esborrem les anteriors
      TelegramLinksRepository.deleteByBotId(bot.id);
      TelegramLinksRepository.create({
        id: newId(),
        telegram_bot_id: bot.id,
        code_hash: sha256hex(code),
        expires_at: expiresAt,
      });
      TelegramBotsRepository.update(bot.id, {
        estat: "GRUP_PENDENT",
        updated_at: new Date().toISOString(),
      });

      const body: TelegramLinkResponse = {
        url: `https://t.me/${bot.bot_username}?startgroup=${code}`,
        expires_at: expiresAt,
        bot_username: bot.bot_username,
        bot_name: bot.bot_name,
      };
      return reply.send(body);
    },
  );
}
