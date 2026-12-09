// Missatge de prova al grup vinculat: el que confirma que el bot i el grup parlen.
import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";

import { TelegramBotsRepository } from "../../db/repositories/telegramRepository.js";
import { sendMessage } from "../../services/telegramService.js";
import { APP_NAME } from "../../utils/appInfo.js";
import { decrypt } from "../../utils/crypto.js";
import { adfIdParamsSchema } from "../../utils/identifiers.js";
import { adfExists, manage, testBodySchema, TOKEN_UNREADABLE } from "./shared.js";

/** Envia un missatge de l'usuari o l'avís de prova per defecte. */
export function registerTelegramTestRoutes(app: FastifyInstance): void {
  const typed = app.withTypeProvider<ZodTypeProvider>();

  // POST /api/adfs/:id/telegram/test — envia un missatge (o prova per defecte) al grup vinculat.
  typed.post(
    "/api/adfs/:id/telegram/test",
    {
      preHandler: manage,
      schema: {
        tags: ["telegram"],
        summary: "Envia un missatge de prova al grup vinculat",
        params: adfIdParamsSchema,
        body: testBodySchema,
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
      if (bot.estat !== "CONFIGURAT" || bot.chat_id === null) {
        return reply.code(400).send({ error: "El grup encara no està vinculat" });
      }

      const userMessage =
        typeof request.body?.message === "string" ? request.body.message.trim().slice(0, 4096) : "";
      try {
        if (userMessage) {
          // Mode pla: el missatge és de l'usuari, no l'interpretem com a HTML
          await sendMessage(token, bot.chat_id, userMessage, { parse_mode: undefined });
        } else {
          await sendMessage(
            token,
            bot.chat_id,
            `🔔 <b>Notificació de prova</b> — Aquest grup rep els avisos de l'aplicació ${APP_NAME}. Funciona!`,
          );
        }
      } catch (err) {
        return reply.code(502).send({
          error: `No s'ha pogut enviar el missatge: ${err instanceof Error ? err.message : "error de Telegram"}`,
        });
      }
      return reply.send({ ok: true });
    },
  );
}
