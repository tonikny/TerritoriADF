import type { TelegramStatus, TelegramStatusResponse } from "@territoriadf/contracts/telegram";
import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { randomBytes } from "node:crypto";
import { z } from "zod";

import {
  TelegramBotsRepository,
  TelegramLinksRepository,
} from "../../db/repositories/telegramRepository.js";
import { hasPermission } from "../../permissions.js";
import { audit } from "../../services/audit.js";
import { latestTelegramFailure } from "../../services/telegramIssues.js";
import {
  deleteWebhook,
  getChatInviteLink,
  getMe,
  setWebhook,
} from "../../services/telegramService.js";
import { appBaseUrl } from "../../utils/appUrl.js";
import { config } from "../../utils/config.js";
import { decrypt, encrypt } from "../../utils/crypto.js";
import { adfIdParamsSchema } from "../../utils/identifiers.js";
import { adfExists, manage, read, TOKEN_PATTERN } from "./shared.js";

/** El token arriba com a text; es valida al handler per conservar els missatges. */
const registerBodySchema = z.object({ token: z.unknown().optional() }).optional();

/** Estat, registre (`POST`) i desvinculació (`DELETE`) del bot de Telegram. */
export function registerTelegramBotRoutes(app: FastifyInstance): void {
  const typed = app.withTypeProvider<ZodTypeProvider>();

  typed.get(
    "/api/adfs/:id/telegram/status",
    {
      preHandler: read,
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

      // Si el token no es pot desxifrar (p. ex. s'ha canviat ENCRYPTION_SECRET) no
      // es pot enviar res: no podem anunciar la configuració com a correcta.
      const token = bot.token_enc ? decrypt(bot.token_enc) : null;
      const estat = token ? (bot.estat ?? "NO_CONFIGURAT") : "TOKEN_INVALID";
      // Un CONFIGURAT sense chat_id no pot enviar missatges: es presenta com a
      // grup pendent perquè la UI no menteixi.
      const status: TelegramStatus =
        estat === "CONFIGURAT" && bot.chat_id === null ? "GRUP_PENDENT" : estat;

      // Els membres de l'ADF només necessiten saber a quin grup arriben els
      // avisos. Les dades del bot són de configuració i només surten a qui la
      // gestiona.
      const user = request.authUser;
      const canManage = !!user && hasPermission(user.role, "manage_telegram");

      // L'enllaç serveix al voluntari per entrar-hi i al coordinador per
      // enviar-lo a qui hi ha d'entrar. Telegram no sempre el dona: si el bot
      // no hi pot convidar, el camp no surt.
      let inviteLink: string | null = null;
      if (token && bot.chat_id !== null) {
        try {
          inviteLink = await getChatInviteLink(token, bot.chat_id);
        } catch {
          // Telegram pot no donar enllaç (bot sense permís al grup): se n'omet.
        }
      }

      // Un enviament fallit o un bot fora del grup només interessa a qui el pot
      // arreglar; el voluntari no hi pot fer res.
      const lastFailure = canManage ? latestTelegramFailure(adfId) : null;

      const body: TelegramStatusResponse = {
        status,
        group_name: bot.group_name,
        ...(inviteLink ? { invite_link: inviteLink } : {}),
        ...(lastFailure ? { last_failure: lastFailure } : {}),
        ...(canManage ? { bot_username: bot.bot_username, bot_name: bot.bot_name } : {}),
      };
      return reply.send(body);
    },
  );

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
        botId = randomBytes(16).toString("hex");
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
