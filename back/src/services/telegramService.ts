// Servei Telegram per ADF: registra bots, gestiona webhooks i envia notificacions.
import { createHash } from "node:crypto";
import { AdfsRepository } from "../db/repositories/adfsRepository.js";
import { TelegramBotsRepository } from "../db/repositories/telegramRepository.js";
import { config } from "../utils/config.js";
import { decrypt } from "../utils/crypto.js";
import { logger } from "../utils/logger.js";
import { sendTelegramMessage, telegramConfigured } from "../utils/telegram.js";
import { escapeHtml } from "./monitoring/text.js";
import {
  claimTelegramFailureAlert,
  clearTelegramIssue,
  recordTelegramIssue,
} from "./telegramIssues.js";

const log = logger.child({ module: "telegram", operation: "service" });

const API = config.TELEGRAM_API_URL.replace(/\/+$/, "");

export function sha256hex(input: string): string {
  return createHash("sha256").update(input).digest("hex");
}

/** Puja la informació del bot a Telegram (getMe) i valida el token. */
export interface BotInfo {
  id: number;
  username: string;
  first_name: string;
  can_join_groups?: boolean;
}

async function callBot(token: string, method: string, body?: Record<string, unknown>) {
  const res = await fetch(`${API}/bot${token}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    ...(body ? { body: JSON.stringify(body) } : {}),
    // Sense límit, un Telegram inabastable deixa l'operació penjada per sempre:
    // al re-registre bloquejaria els bots següents i al webhook, l'usuari.
    signal: AbortSignal.timeout(15_000),
  });
  const data = (await res.json().catch(() => ({ ok: false }))) as {
    ok: boolean;
    result?: unknown;
    description?: string;
    error_code?: number;
  };
  if (!res.ok || data.ok !== true) {
    throw new Error(data.description || `Telegram ${method} (${res.status})`);
  }
  return data.result as Record<string, never>;
}

export async function getMe(token: string): Promise<BotInfo> {
  const r = (await callBot(token, "getMe")) as unknown as BotInfo;
  if (!r?.id || !r?.username) {
    throw new Error("El token no correspon a cap bot vàlid");
  }
  return r;
}

export async function setWebhook(
  token: string,
  url: string,
  secretToken: string,
  allowedUpdates: string[] = ["message", "my_chat_member"],
) {
  await callBot(token, "setWebhook", {
    url,
    allowed_updates: allowedUpdates,
    drop_pending_updates: true,
    secret_token: secretToken,
  });
}

export async function deleteWebhook(token: string) {
  await callBot(token, "deleteWebhook", {});
}

export async function sendMessage(
  token: string,
  chatId: number,
  text: string,
  extra?: Record<string, unknown>,
) {
  await callBot(token, "sendMessage", {
    chat_id: chatId,
    text,
    parse_mode: "HTML",
    link_preview_options: { is_disabled: false, prefer_large_media: true },
    ...extra,
  });
}

/** Quant temps es recorda un enllaç i quant un «no n'hi ha» (per si es corregeix). */
const INVITE_LINK_TTL_MS = 10 * 60_000;
const INVITE_LINK_MISSING_TTL_MS = 60_000;

const inviteLinkCache = new Map<number, { link: string | null; at: number }>();

/** Buidar la memòria de l'enllaç: els tests ho fan abans de cada cas. */
export function clearInviteLinkCache(): void {
  inviteLinkCache.clear();
}

/**
 * Enllaç perquè una persona nova entri al grup. Telegram només el dona si el
 * bot hi pot convidar (administrador amb permís d'invitacions); si no, `null`.
 *
 * Es desa a memòria per xat: l'estat de Telegram es consulta sovint (qui
 * configura el panell el refresca cada 10 s) i no cal preguntar-ho cada cop.
 * Un `null` es recorda menys estona, perquè donar permís al bot es noti aviat.
 */
export async function getChatInviteLink(token: string, chatId: number): Promise<string | null> {
  const cached = inviteLinkCache.get(chatId);
  if (cached) {
    const ttl = cached.link ? INVITE_LINK_TTL_MS : INVITE_LINK_MISSING_TTL_MS;
    if (Date.now() - cached.at < ttl) {
      return cached.link;
    }
  }

  let link: string | null = null;
  try {
    const chat = (await callBot(token, "getChat", { chat_id: chatId })) as {
      invite_link?: unknown;
    };
    link = typeof chat.invite_link === "string" ? chat.invite_link : null;
  } catch (err) {
    // Sense permís per veure el xat no hi ha enllaç; no ha de tombar l'estat.
    log.warn({ err, chatId }, "No s'ha pogut demanar l'enllaç d'invitació");
  }
  inviteLinkCache.set(chatId, { link, at: Date.now() });
  return link;
}

/** Envia una notificació a l'ADF si té un bot configurat i vinculat a un grup. */
export async function sendToAdf(adfId: number, text: string) {
  const row = TelegramBotsRepository.findConfiguredByAdf(adfId);
  if (!row || row.chat_id === null) {
    return;
  }
  const token = row.token_enc ? decrypt(row.token_enc) : null;
  if (!token) {
    log.warn({ adfId }, "No es pot desxifrar el token del bot de Telegram");
    return;
  }
  try {
    await sendMessage(token, row.chat_id, text);
    // Si l'últim enviament havia fallat, el problema ja no hi és: es resol sol
    // perquè el panell de configuració deixi d'avisar.
    clearTelegramIssue(adfId, "TELEGRAM_SEND_FAILED");
  } catch (err) {
    log.error({ err, adfId }, "Error enviant notificació de Telegram a l'ADF");
    // El fallo queda al monitoratge i la fitxa de Telegram el mostra a qui la
    // gestiona; el digest i el panell el fan visible a l'admin.
    const message = err instanceof Error ? err.message : String(err);
    recordTelegramIssue({
      adfId,
      code: "TELEGRAM_SEND_FAILED",
      route: "telegram:sendToAdf",
      message,
    });
    // Qui configura ho veu a la fitxa, però pot no obrir-la: el bot
    // d'administració en rep un avís, amb un fre per ADF perquè una ratxa de
    // missatges fallits no en dispari un per cadascun.
    if (telegramConfigured() && claimTelegramFailureAlert(adfId, "TELEGRAM_SEND_FAILED")) {
      const name = AdfsRepository.findName(adfId);
      const label = name ? `l'ADF ${adfId} (${escapeHtml(name)})` : `l'ADF ${adfId}`;
      void sendTelegramMessage(
        `⚠️ <b>Telegram</b>: no s'ha pogut enviar un avís al grup de ${label}.\n` +
          `Motiu: ${escapeHtml(message)}\n` +
          "Comprova el bot i el grup a Ajustos → Notificacions de Telegram.",
      );
    }
  }
}
