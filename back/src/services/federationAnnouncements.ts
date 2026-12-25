import type { FederationAnnouncement } from "@territoriadf/contracts/federations";

import { TelegramBotsRepository } from "../db/repositories/telegramRepository.js";
import { defaultDeps, type ServiceDeps } from "./deps.js";
import { escapeHtml } from "./monitoring/text.js";

export type FederationAnnouncementNotification = {
  federationName: string;
  clientBaseUrl?: string | undefined;
  /** Cert quan el comunicat ja existia i s'ha editat. */
  updated?: boolean;
};

/** Text de Telegram d'un comunicat de federació (HTML, com la resta d'avisos). */
function buildFederationAnnouncementText(
  announcement: Pick<
    FederationAnnouncement,
    "id" | "titol" | "cos" | "all_adfs" | "adfs" | "attachment"
  >,
  options: FederationAnnouncementNotification,
  adfId: number,
): string {
  const lines = [
    options.updated
      ? "📢 <b>Comunicat de federació actualitzat</b>"
      : "📢 <b>Comunicat de federació</b>",
    `<b>${escapeHtml(announcement.titol)}</b>`,
    escapeHtml(announcement.cos.slice(0, 300)),
    `🏛️ ${escapeHtml(options.federationName)}`,
  ];
  if (announcement.all_adfs) {
    lines.push("📍 Per a totes les ADFs de la federació");
  } else if (announcement.adfs.length > 0) {
    const noms = announcement.adfs.map((adf) => escapeHtml(adf.nom)).join(", ");
    lines.push(`📍 Per a ${noms}`);
  }
  if (announcement.attachment) {
    lines.push(`📎 Adjunt: ${escapeHtml(announcement.attachment.filename)}`);
  }
  if (options.clientBaseUrl) {
    const url = `${options.clientBaseUrl}/?adf=${adfId}&comunicat=${encodeURIComponent(announcement.id)}`;
    lines.push(`🔗 <a href="${escapeHtml(url)}">Obre el comunicat</a>`);
  }
  return lines.join("\n");
}

/**
 * Avisa per Telegram els grups configurats de les ADFs destinatàries del
 * comunicat. Cada grup rep un enllaç amb la seva ADF per obrir el comunicat a
 * l'aplicació. El notifier no llança mai: un enviament fallit no ha de fer
 * fallar l'alta.
 */
export async function notifyFederationAnnouncement(
  announcement: FederationAnnouncement,
  options: FederationAnnouncementNotification,
  deps: ServiceDeps = defaultDeps,
): Promise<void> {
  const configured = new Set(TelegramBotsRepository.findConfiguredAdfIds());
  const recipients = announcement.adfs
    .map((adf) => adf.id)
    .filter((adfId) => configured.has(adfId));
  if (recipients.length === 0) {
    return;
  }
  await Promise.allSettled(
    recipients.map((adfId) =>
      deps.notifier.notifyAdf(adfId, buildFederationAnnouncementText(announcement, options, adfId)),
    ),
  );
}
