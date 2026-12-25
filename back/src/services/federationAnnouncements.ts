import type { FederationAnnouncement } from "@territoriadf/contracts/federations";

import { FederationRepository } from "../db/repositories/federationsRepository.js";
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
  announcement: Pick<FederationAnnouncement, "id" | "titol" | "cos" | "adf_nom" | "attachment">,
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
  if (announcement.adf_nom) {
    lines.push(`📍 Per a ${escapeHtml(announcement.adf_nom)}`);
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
 * Avisa per Telegram els grups configurats de les ADFs de la federació. Un
 * comunicat destinat a una ADF concreta només va al grup d'aquella ADF. Cada
 * grup rep un enllaç amb la seva ADF per obrir el comunicat a l'aplicació. El
 * notifier no llança mai: un enviament fallit no ha de fer fallar l'alta.
 */
export async function notifyFederationAnnouncement(
  announcement: FederationAnnouncement,
  options: FederationAnnouncementNotification,
  deps: ServiceDeps = defaultDeps,
): Promise<void> {
  const adfs = FederationRepository.findAdfs(announcement.federation_id);
  const adfIds =
    announcement.adf_id === null
      ? adfs.map((adf) => adf.id)
      : adfs.filter((adf) => adf.id === announcement.adf_id).map((adf) => adf.id);
  const configured = new Set(TelegramBotsRepository.findConfiguredAdfIds());
  const recipients = adfIds.filter((adfId) => configured.has(adfId));
  if (recipients.length === 0) {
    return;
  }
  await Promise.allSettled(
    recipients.map((adfId) =>
      deps.notifier.notifyAdf(adfId, buildFederationAnnouncementText(announcement, options, adfId)),
    ),
  );
}
