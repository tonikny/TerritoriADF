import type { FederationAnnouncement } from "@territoriadf/contracts/federations";

import { FederationRepository } from "../db/repositories/federationsRepository.js";
import { TelegramBotsRepository } from "../db/repositories/telegramRepository.js";
import { defaultDeps, type ServiceDeps } from "./deps.js";
import { escapeHtml } from "./monitoring/text.js";

/** Text de Telegram d'un comunicat de federació (HTML, com la resta d'avisos). */
function buildFederationAnnouncementText(
  announcement: Pick<FederationAnnouncement, "titol" | "cos" | "adf_nom">,
  federationName: string,
): string {
  const lines = [
    "📢 <b>Comunicat de federació</b>",
    `<b>${escapeHtml(announcement.titol)}</b>`,
    escapeHtml(announcement.cos.slice(0, 300)),
    `🏛️ ${escapeHtml(federationName)}`,
  ];
  if (announcement.adf_nom) {
    lines.push(`📍 Per a ${escapeHtml(announcement.adf_nom)}`);
  }
  return lines.join("\n");
}

/**
 * Avisa per Telegram els grups configurats de les ADFs de la federació. Un
 * comunicat destinat a una ADF concreta només va al grup d'aquella ADF. El
 * notifier no llança mai: un enviament fallit no ha de fer fallar l'alta.
 */
export async function notifyFederationAnnouncement(
  announcement: FederationAnnouncement,
  federationName: string,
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
  const text = buildFederationAnnouncementText(
    { titol: announcement.titol, cos: announcement.cos, adf_nom: announcement.adf_nom },
    federationName,
  );
  await Promise.allSettled(recipients.map((adfId) => deps.notifier.notifyAdf(adfId, text)));
}
