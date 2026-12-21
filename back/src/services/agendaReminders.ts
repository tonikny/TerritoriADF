import type { AgendaEvent, AgendaTipus } from "@territoriadf/contracts/agenda";

import { AgendaRepository } from "../db/repositories/agendaRepository.js";
import { FederationRepository } from "../db/repositories/federationsRepository.js";
import { TelegramBotsRepository } from "../db/repositories/telegramRepository.js";
import { defaultDeps, type ServiceDeps } from "./deps.js";
import { escapeHtml } from "./monitoring/text.js";

const TIME_ZONE = "Europe/Madrid";

const DAY_FULL = new Intl.DateTimeFormat("ca-ES", {
  timeZone: TIME_ZONE,
  day: "numeric",
  month: "long",
});
const DAY_SHORT = new Intl.DateTimeFormat("ca-ES", {
  timeZone: TIME_ZONE,
  day: "numeric",
  month: "short",
});
const TIME = new Intl.DateTimeFormat("ca-ES", {
  timeZone: TIME_ZONE,
  hour: "2-digit",
  minute: "2-digit",
});
const DAY_KEY = new Intl.DateTimeFormat("en-CA", {
  timeZone: TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
const MADRID_PARTS = new Intl.DateTimeFormat("en-US", {
  timeZone: TIME_ZONE,
  hourCycle: "h23",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
});

/** Els esdeveniments de tot el dia es recorden a les 09:00, no a mitjanit. */
const ALL_DAY_REMINDER_HOUR = 9;

const TIPUS_LABELS: Record<AgendaTipus, string> = {
  guardia: "Guàrdia",
  formacio: "Formació",
  assemblea: "Assemblea",
  manteniment: "Manteniment",
  altre: "Altre",
};

function dayKey(iso: string): string {
  return DAY_KEY.format(new Date(iso));
}

/** Hora de paret d'Europa/Madrid → instant UTC. */
function madridWallTimeToUtc(year: number, month: number, day: number, hour: number): Date {
  const guess = Date.UTC(year, month - 1, day, hour, 0);
  const parts = MADRID_PARTS.formatToParts(new Date(guess));
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((part) => part.type === type)?.value ?? "0");
  const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"));
  return new Date(guess - (asUtc - guess));
}

/** Instant de referència: l'inici, o les 09:00 del dia si és de tot el dia. */
function reminderAnchorMs(event: AgendaEvent): number {
  if (!event.tot_el_dia) {
    return Date.parse(event.inici);
  }
  const [year, month, day] = dayKey(event.inici).split("-").map(Number);
  return madridWallTimeToUtc(year ?? 1970, month ?? 1, day ?? 1, ALL_DAY_REMINDER_HOUR).getTime();
}

function isReminderDue(event: AgendaEvent, nowMs: number): boolean {
  const minutes = event.recordatori_minuts;
  if (minutes === null || nowMs >= Date.parse(event.fi)) {
    return false;
  }
  if (!event.tot_el_dia && nowMs >= Date.parse(event.inici)) {
    return false;
  }
  return reminderAnchorMs(event) - minutes * 60_000 <= nowMs;
}

/** Text de quan és l'activitat, en hora local d'Europa/Madrid. */
function formatReminderWhen(event: Pick<AgendaEvent, "inici" | "fi" | "tot_el_dia">): string {
  const start = new Date(event.inici);
  const end = new Date(event.fi);
  if (event.tot_el_dia) {
    const startDay = dayKey(event.inici);
    const endDay = dayKey(event.fi);
    return startDay === endDay
      ? DAY_FULL.format(start)
      : `${DAY_FULL.format(start)} – ${DAY_FULL.format(end)}`;
  }
  if (dayKey(event.inici) === dayKey(event.fi)) {
    return `${DAY_SHORT.format(start)} · ${TIME.format(start)}–${TIME.format(end)}`;
  }
  return `${DAY_SHORT.format(start)} ${TIME.format(start)} – ${DAY_SHORT.format(end)} ${TIME.format(end)}`;
}

export function buildAgendaReminderText(event: AgendaEvent): string {
  const lines = [
    "⏰ <b>Recordatori d'agenda</b>",
    `<b>${escapeHtml(event.titol)}</b>`,
    `🗓️ ${formatReminderWhen(event)}`,
    `🏷️ ${TIPUS_LABELS[event.tipus]}`,
  ];
  if (event.lloc) {
    lines.push(`📍 ${escapeHtml(event.lloc)}`);
  }
  if (event.descripcio) {
    lines.push(`📝 ${escapeHtml(event.descripcio.slice(0, 300))}`);
  }
  return lines.join("\n");
}

/**
 * Envia els recordatoris que ja toca. Un esdeveniment `TOTES_ADFS` arriba a tots
 * els grups de Telegram configurats; un `FEDERACIO`, als grups de les ADFs de la
 * seva federació; un de privat, només al de la seva ADF. Es marca com a enviat
 * abans d'enviar: el notifier no llança mai i així un reinici no el duplica.
 */
export async function runAgendaReminders(deps: ServiceDeps = defaultDeps): Promise<number> {
  const now = deps.clock.nowIso();
  const nowMs = Date.parse(now);
  const due = AgendaRepository.findPendingReminders(now).filter((event) =>
    isReminderDue(event, nowMs),
  );
  if (due.length === 0) {
    return 0;
  }

  const sends: Promise<void>[] = [];
  let claimed = 0;
  for (const event of due) {
    if (!AgendaRepository.markReminderSent(event.id, now)) {
      continue;
    }
    claimed += 1;
    const text = buildAgendaReminderText(event);
    let recipients: number[];
    if (event.visibilitat === "TOTES_ADFS") {
      recipients = [event.adf_id, ...TelegramBotsRepository.findConfiguredAdfIds()];
    } else if (event.visibilitat === "FEDERACIO" && event.federation_id !== null) {
      const federationAdfs = new Set(
        FederationRepository.findAdfs(event.federation_id).map((adf) => adf.id),
      );
      recipients = TelegramBotsRepository.findConfiguredAdfIds().filter((adfId) =>
        federationAdfs.has(adfId),
      );
    } else {
      recipients = [event.adf_id];
    }
    for (const adfId of new Set(recipients)) {
      sends.push(deps.notifier.notifyAdf(adfId, text));
    }
  }
  await Promise.allSettled(sends);
  return claimed;
}
