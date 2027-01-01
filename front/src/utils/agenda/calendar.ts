// Utilitats pures de dates de l'agenda. Tot es desa i es compara en UTC (ISO
// 8601 amb `Z`), però les graelles, els formularis i els textos es calculen i
// es mostren en l'hora local d'Europa/Madrid, que és la de totes les ADFs.
import type { AgendaEvent, AgendaTipus, AgendaVisibilitat } from "@territoriadf/contracts/agenda";

const AGENDA_TIME_ZONE = "Europe/Madrid";

type DateParts = { year: number; month: number; day: number; hour: number; minute: number };

const partsFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: AGENDA_TIME_ZONE,
  hourCycle: "h23",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
});

function madridParts(date: Date): DateParts {
  const parts = partsFormatter.formatToParts(date);
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((part) => part.type === type)!.value);
  return {
    year: get("year"),
    month: get("month"),
    day: get("day"),
    hour: get("hour"),
    minute: get("minute"),
  };
}

function timeZoneOffsetMs(date: Date): number {
  const p = madridParts(date);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, date.getUTCSeconds());
  return asUtc - Math.floor(date.getTime() / 1000) * 1000;
}

/** Hora de paret d'Europa/Madrid → instant UTC. */
function madridWallTimeToUtc(year: number, month: number, day: number, hour = 0, minute = 0): Date {
  const guess = Date.UTC(year, month - 1, day, hour, minute);
  const offset = timeZoneOffsetMs(new Date(guess));
  return new Date(guess - offset);
}

const pad = (value: number) => String(value).padStart(2, "0");

/** Data local `YYYY-MM-DD` d'un instant. */
function dayKeyOf(date: Date): string {
  const p = madridParts(date);
  return `${p.year}-${pad(p.month)}-${pad(p.day)}`;
}

export function parseDayKey(key: string): { year: number; month: number; day: number } {
  const [year, month, day] = key.split("-");
  return { year: Number(year), month: Number(month ?? 1), day: Number(day ?? 1) };
}

export function addDays(key: string, delta: number): string {
  const { year, month, day } = parseDayKey(key);
  const date = new Date(Date.UTC(year, month - 1, day + delta));
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
}

/** Primer dia del mes `delta` mesos després del mes de `key`. */
export function addMonths(key: string, delta: number): string {
  const { year, month } = parseDayKey(key);
  const date = new Date(Date.UTC(year, month - 1 + delta, 1));
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-01`;
}

/** Data local d'avui (`YYYY-MM-DD`). */
export function todayKeyOf(date: Date = new Date()): string {
  return dayKeyOf(date);
}

/** Inici (inclòs) i fi (inclòs) del dia local en UTC. */
function dayBoundsIso(key: string): { from: string; to: string } {
  const { year, month, day } = parseDayKey(key);
  const from = madridWallTimeToUtc(year, month, day, 0, 0);
  const next = addDays(key, 1);
  const nextParts = parseDayKey(next);
  const nextMidnight = madridWallTimeToUtc(nextParts.year, nextParts.month, nextParts.day, 0, 0);
  return { from: from.toISOString(), to: new Date(nextMidnight.getTime() - 1).toISOString() };
}

/**
 * Graella del mes de `anchorKey` (qualsevol dia del mes): 42 dies, sis
 * setmanes, començant pel dilluns.
 */
export function monthGrid(anchorKey: string): string[] {
  const { year, month } = parseDayKey(anchorKey);
  const first = `${year}-${pad(month)}-01`;
  const weekday = new Date(Date.UTC(year, month - 1, 1)).getUTCDay(); // 0 = diumenge
  const offset = weekday === 0 ? 6 : weekday - 1;
  const start = addDays(first, -offset);
  return Array.from({ length: 42 }, (_, index) => addDays(start, index));
}

/** Rang UTC que cobreix tota la graella del mes. */
export function monthRangeIso(anchorKey: string): { from: string; to: string } {
  const days = monthGrid(anchorKey);
  const first = days[0]!;
  const last = days[days.length - 1]!;
  return { from: dayBoundsIso(first).from, to: dayBoundsIso(last).to };
}

/** Setmana (de dilluns a diumenge) que conté `dayKey`. */
export function weekGrid(dayKey: string): string[] {
  const { year, month, day } = parseDayKey(dayKey);
  const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay(); // 0 = diumenge
  const offset = weekday === 0 ? 6 : weekday - 1;
  const start = addDays(dayKey, -offset);
  return Array.from({ length: 7 }, (_, index) => addDays(start, index));
}

/** Rang UTC que cobreix tota la setmana de `dayKey`. */
export function weekRangeIso(dayKey: string): { from: string; to: string } {
  const days = weekGrid(dayKey);
  return {
    from: dayBoundsIso(days[0]!).from,
    to: dayBoundsIso(days[days.length - 1]!).to,
  };
}

/** Properes activitats: des de l'inici d'avui fins a 60 dies després. */
export function upcomingRangeIso(now: Date = new Date()): { from: string; to: string } {
  const today = dayKeyOf(now);
  return { from: dayBoundsIso(today).from, to: dayBoundsIso(addDays(today, 60)).to };
}

/** Esdeveniments que toquen un dia local de la graella. */
export function eventsOnDay(events: readonly AgendaEvent[], dayKey: string): AgendaEvent[] {
  const { from, to } = dayBoundsIso(dayKey);
  return events
    .filter((event) => event.inici <= to && event.fi >= from)
    .sort((a, b) => a.inici.localeCompare(b.inici));
}

/** Converteix una data+hora local del formulari (`YYYY-MM-DDTHH:mm`) en UTC. */
export function localDateTimeToIso(value: string): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value);
  if (!match) {
    return null;
  }
  const [, y, m, d, h, min] = match;
  const date = madridWallTimeToUtc(Number(y), Number(m), Number(d), Number(h), Number(min));
  return date.toISOString();
}

/** Valor `datetime-local` del formulari a partir d'un instant UTC. */
export function toDateTimeInput(iso: string): string {
  const p = madridParts(new Date(iso));
  return `${p.year}-${pad(p.month)}-${pad(p.day)}T${pad(p.hour)}:${pad(p.minute)}`;
}

/** Valor `date` del formulari a partir d'un instant UTC. */
export function toDateInput(iso: string): string {
  return dayKeyOf(new Date(iso));
}

/** Festa de dia complet: de la mitjanit del primer dia a les 23:59:59.999 de l'últim. */
export function allDayRangeIso(startKey: string, endKey: string): { from: string; to: string } {
  return { from: dayBoundsIso(startKey).from, to: dayBoundsIso(endKey).to };
}

export function parseDateInput(value: string): string | null {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : null;
}

// --- Textos ---

const DAY_FORMATTER = new Intl.DateTimeFormat("ca-ES", {
  timeZone: AGENDA_TIME_ZONE,
  day: "numeric",
  month: "long",
});

const DAY_SHORT_FORMATTER = new Intl.DateTimeFormat("ca-ES", {
  timeZone: AGENDA_TIME_ZONE,
  day: "numeric",
  month: "short",
});

const MONTH_FORMATTER = new Intl.DateTimeFormat("ca-ES", {
  timeZone: "UTC",
  month: "long",
});

const TIME_FORMATTER = new Intl.DateTimeFormat("ca-ES", {
  timeZone: AGENDA_TIME_ZONE,
  hour: "2-digit",
  minute: "2-digit",
});

function formatDay(iso: string): string {
  return DAY_FORMATTER.format(new Date(iso));
}

function formatDayShort(iso: string): string {
  return DAY_SHORT_FORMATTER.format(new Date(iso));
}

/** Nom del mes d'un `anchorKey` (qualsevol dia del mes), sense el dia. */
export function formatMonth(anchorKey: string): string {
  const { year, month } = parseDayKey(anchorKey);
  return MONTH_FORMATTER.format(new Date(Date.UTC(year, month - 1, 15, 12)));
}

function dayKeyDate(key: string): Date {
  return new Date(`${key}T12:00:00.000Z`);
}

/** Text llegible d'una data `YYYY-MM-DD` (dia local). */
export function formatDateKey(key: string): string {
  return DAY_FORMATTER.format(dayKeyDate(key));
}

const INSTANT_FORMATTER = new Intl.DateTimeFormat("ca-ES", {
  timeZone: AGENDA_TIME_ZONE,
  dateStyle: "medium",
  timeStyle: "short",
});

/** Text d'un instant UTC en hora local (p. ex. la data en què es va fer una tasca). */
export function formatInstant(iso: string): string {
  return INSTANT_FORMATTER.format(new Date(iso));
}

/** Text de la setmana: «15 – 21 de desembre» o «29 des. – 4 de gener». */
export function formatWeek(dayKey: string): string {
  const days = weekGrid(dayKey);
  const first = days[0]!;
  const last = days[days.length - 1]!;
  const a = parseDayKey(first);
  const b = parseDayKey(last);
  if (a.year === b.year && a.month === b.month) {
    return `${a.day} – ${DAY_FORMATTER.format(dayKeyDate(last))}`;
  }
  return `${DAY_SHORT_FORMATTER.format(dayKeyDate(first))} – ${DAY_SHORT_FORMATTER.format(dayKeyDate(last))}`;
}

function formatTime(iso: string): string {
  return TIME_FORMATTER.format(new Date(iso));
}

/** Text llegible de quan és un esdeveniment. */
export function formatEventWhen(event: Pick<AgendaEvent, "inici" | "fi" | "tot_el_dia">): string {
  if (event.tot_el_dia) {
    const start = dayKeyOf(new Date(event.inici));
    const end = dayKeyOf(new Date(event.fi));
    if (start === end) {
      return formatDay(event.inici);
    }
    return `${formatDay(event.inici)} – ${formatDay(event.fi)}`;
  }
  if (dayKeyOf(new Date(event.inici)) === dayKeyOf(new Date(event.fi))) {
    return `${formatDayShort(event.inici)} · ${formatTime(event.inici)}–${formatTime(event.fi)}`;
  }
  return `${formatDayShort(event.inici)} ${formatTime(event.inici)} – ${formatDayShort(event.fi)} ${formatTime(event.fi)}`;
}

export const TIPUS_LABELS: Record<AgendaTipus, string> = {
  guardia: "Guàrdia",
  formacio: "Formació",
  assemblea: "Assemblea",
  manteniment: "Manteniment",
  altre: "Altre",
};

export const TIPUS_OPTIONS: { value: AgendaTipus; label: string }[] = (
  Object.keys(TIPUS_LABELS) as AgendaTipus[]
).map((value) => ({ value, label: TIPUS_LABELS[value] }));

export const VISIBILITAT_LABELS: Record<AgendaVisibilitat, string> = {
  ADF_PRIVADA: "Només la meva ADF",
  TOTES_ADFS: "Totes les ADFs",
  FEDERACIO: "Tota la federació",
};

/** Opcions de visibilitat segons el que pot gestionar qui obre el formulari. */
export function agendaVisibilityOptions(
  canManageAdf: boolean,
  canManageFederation: boolean,
): { value: AgendaVisibilitat; label: string }[] {
  const values: AgendaVisibilitat[] = [];
  if (canManageAdf) {
    values.push("ADF_PRIVADA", "TOTES_ADFS");
  }
  if (canManageFederation) {
    values.push("FEDERACIO");
  }
  return values.map((value) => ({ value, label: VISIBILITAT_LABELS[value] }));
}

/** Recordatoris disponibles per Telegram, en minuts abans de l'inici. */
export const RECORDATORI_OPTIONS: { value: number | null; label: string }[] = [
  { value: null, label: "Cap" },
  { value: 10, label: "10 minuts abans" },
  { value: 30, label: "30 minuts abans" },
  { value: 60, label: "1 hora abans" },
  { value: 120, label: "2 hores abans" },
  { value: 1440, label: "1 dia abans" },
  { value: 2880, label: "2 dies abans" },
  { value: 10080, label: "1 setmana abans" },
];

export function formatRecordatori(minutes: number | null): string {
  return (
    RECORDATORI_OPTIONS.find((option) => option.value === minutes)?.label ??
    `${minutes} minuts abans`
  );
}

export const WEEKDAY_LABELS = ["dl", "dt", "dc", "dj", "dv", "ds", "dg"] as const;
