// Configuració del bot de Telegram d'una ADF: estat, registre i desvinculació.
import type { TelegramStatusResponse } from "@territoriadf/contracts/telegram";
import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { randomBytes } from "node:crypto";

import {
  TelegramBotsRepository,
  TelegramLinksRepository,
} from "../../db/repositories/telegramRepository.js";
import { audit } from "../../services/audit.js";
import { deleteWebhook, getMe, setWebhook } from "../../services/telegramService.js";
import { appBaseUrl } from "../../utils/appUrl.js";
import { config } from "../../utils/config.js";
import { decrypt, encrypt } from "../../utils/crypto.js";
import { adfIdParamsSchema } from "../../utils/identifiers.js";
import { adfExists, manage, newId, registerBodySchema, TOKEN_PATTERN } from "./shared.js";

/** Estat, registre (`POST`) i desvinculació (`DELETE`) del bot de Telegram. */
export function registerTelegramBotRoutes(app: FastifyInstance): void {
  const typed = app.withTypeProvider<ZodTypeProvider>();

  // GET /api/adfs/:id/telegram/status — estat actual de la configuració.
  typed.get(
    "/api/adfs/:id/telegram/status",
    {
      preHandler: manage,
      schema: {
        tags: ["telegram"],
        summary: "Estat de la configuració de Telegram de l'ADF",
        params: adfIdParamsSchema,
      },
    },
    async (request, reply) => {
      const adfId = request.params.id;
      const bot = TelegramBotsRepository.findByAdf(adfId);
      if (!bot) {
        const body: TelegramStatusResponse = { status: "NO_CONFIGURAT" };
        return reply.send(body);
      }
      const token = bot.token_enc ? decrypt(bot.token_enc) : null;
      // Si el token no es pot desxifrar (p. ex. s'ha canviat ENCRYPTION_SECRET) no
      // es pot enviar res: no podem anunciar la configuració com a correcta.
      if (!token) {
        const body: TelegramStatusResponse = {
          status: "TOKEN_INVALID",
          bot_username: bot.bot_username,
          bot_name: bot.bot_name,
          group_name: bot.group_name,
        };
        return reply.send(body);
      }
      // Un estat CONFIGURAT sense chat_id no pot enviar missatges: el tractem com
      // a grup pendent de vincular perquè la UI no menteixi.
      const estat = bot.estat ?? "NO_CONFIGURAT";
      const effectiveStatus =
        estat === "CONFIGURAT" && bot.chat_id === null ? "GRUP_PENDENT" : estat;
      const body: TelegramStatusResponse = {
        status: effectiveStatus,
        bot_username: bot.bot_username,
        bot_name: bot.bot_name,
        group_name: bot.group_name,
      };
      return reply.send(body);
    },
  );

  // POST /api/adfs/:id/telegram — registra el bot (token de BotFather).
  typed.post(
    "/api/adfs/:id/telegram",
    {
      preHandler: manage,
      schema: {
        tags: ["telegram"],
        summary: "Registra el bot de Telegram de l'ADF",
        params: adfIdParamsSchema,
        body: registerBodySchema,
      },
    },
    async (request, reply) => {
      const adfId = request.params.id;
      if (!adfExists(adfId)) {
        return reply.code(404).send({ error: "ADF no trobada" });
      }

      const token = String(request.body?.token ?? "").trim();
      if (!token) {
        return reply.code(400).send({ error: "Falta el token del bot" });
      }
      if (!TOKEN_PATTERN.test(token)) {
        return reply.code(400).send({
          error: "Format de token no vàlid. Copia el token complet que et dona @BotFather.",
        });
      }

      let botInfo;
      try {
        botInfo = await getMe(token);
      } catch (err) {
        return reply.code(400).send({
          error: `El token no és vàlid o no correspon a cap bot (${err instanceof Error ? err.message : "error de Telegram"})`,
        });
      }

      // Un bot no pot estar assignat a dues ADFs
      const duplicated = TelegramBotsRepository.findByBotIdExceptAdf(botInfo.id, adfId);
      if (duplicated) {
        return reply.code(409).send({ error: "Aquest bot ja està vinculat a una altra ADF" });
      }

      let botId: string;
      const existing = TelegramBotsRepository.findByAdf(adfId);
      if (existing) {
        try {
          const oldToken = existing.token_enc ? decrypt(existing.token_enc) : null;
          if (oldToken) {
            await deleteWebhook(oldToken);
          }
        } catch {
          /* webhook antic pot no existir */
        }
        botId = existing.id;
      } else {
        botId = newId();
      }

      const webhookSecret = randomBytes(32).toString("hex");
      const publicBase =
        config.WEBHOOK_PUBLIC_URL?.trim().replace(/\/+$/, "") ?? appBaseUrl(request);
      const webhookUrl = `${publicBase}/api/telegram/webhook/${webhookSecret}`;
      try {
        await setWebhook(token, webhookUrl, webhookSecret);
      } catch (err) {
        return reply.code(502).send({
          error: `No s'ha pogut connectar el webhook amb Telegram (${webhookUrl}): ${
            err instanceof Error ? err.message : "error"
          }`,
        });
      }

      // Si es revalida EL MATEIX bot, conservem el grup ja vinculat: així, si el
      // token s'havia fet indesxifrable, n'hi ha prou de tornar-lo a enganxar i el
      // grup torna a funcionar sense haver de generar un enllaç nou.
      let newEstat: "CONFIGURAT" | "GRUP_PENDENT" | "BOT_CONFIGURAT" = "BOT_CONFIGURAT";
      let newChatId: number | null = null;
      let newGroupName: string | null = null;

      if (existing) {
        if (existing.bot_id === botInfo.id && existing.chat_id !== null) {
          newChatId = existing.chat_id;
          newGroupName = existing.group_name;
          newEstat = existing.estat === "CONFIGURAT" ? "CONFIGURAT" : "GRUP_PENDENT";
        }
        TelegramBotsRepository.update(existing.id, {
          bot_id: botInfo.id,
          bot_username: botInfo.username,
          bot_name: botInfo.first_name,
          token_enc: encrypt(token),
          webhook_secret: webhookSecret,
          chat_id: newChatId,
          group_name: newGroupName,
          estat: newEstat,
          updated_at: new Date().toISOString(),
        });
      } else {
        TelegramBotsRepository.create({
          id: botId,
          adf_id: adfId,
          bot_id: botInfo.id,
          bot_username: botInfo.username,
          bot_name: botInfo.first_name,
          token_enc: encrypt(token),
          webhook_secret: webhookSecret,
          estat: "BOT_CONFIGURAT",
        });
      }

      // Invalida sol·licituds de vinculació pendents del bot
      TelegramLinksRepository.deleteByBotId(botId);

      audit(request, {
        action: existing ? "telegram_bot.update" : "telegram_bot.create",
        entity: "telegram_bot",
        entityId: botId,
        adfId,
        summary: `Bot @${botInfo.username} ${existing ? "revalidat" : "configurat"} (${newEstat})`,
      });

      const body: TelegramStatusResponse = {
        status: newEstat,
        bot_username: botInfo.username,
        bot_name: botInfo.first_name,
        group_name: newGroupName,
      };
      return reply.send(body);
    },
  );

  // DELETE /api/adfs/:id/telegram — desvincula Telegram (deleteWebhook + neteja).
  typed.delete(
    "/api/adfs/:id/telegram",
    {
      preHandler: manage,
      schema: {
        tags: ["telegram"],
        summary: "Desvincula el bot de Telegram de l'ADF",
        params: adfIdParamsSchema,
      },
    },
    async (request, reply) => {
      const adfId = request.params.id;
      if (!adfExists(adfId)) {
        return reply.code(404).send({ error: "ADF no trobada" });
      }
      const bot = TelegramBotsRepository.findByAdf(adfId);
      if (bot) {
        const token = bot.token_enc ? decrypt(bot.token_enc) : null;
        if (token) {
          try {
            await deleteWebhook(token);
          } catch {
            /* webhook pot no existir en Telegram */
          }
        }
        TelegramLinksRepository.deleteByBotId(bot.id);
        TelegramBotsRepository.delete(bot.id);
        audit(request, {
          action: "telegram_bot.delete",
          entity: "telegram_bot",
          entityId: bot.id,
          adfId,
          summary: `Bot @${bot.bot_username} desvinculat`,
        });
      }
      return reply.send({ ok: true });
    },
  );
}
