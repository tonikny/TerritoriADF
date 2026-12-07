// Formats dels missatges del monitoratge: tots en hora local d'Europa/Madrid,
// com la resta del panell.

export const MINUTE_FORMAT = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/Madrid",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

export const TIME_FORMAT = new Intl.DateTimeFormat("ca-ES", {
  timeZone: "Europe/Madrid",
  hour: "2-digit",
  minute: "2-digit",
});

export { dayOf } from "./dates.js";

export const DATE_FORMAT = new Intl.DateTimeFormat("ca-ES", {
  timeZone: "Europe/Madrid",
  day: "2-digit",
  month: "2-digit",
});

export const WEEKDAY_FORMAT = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/Madrid",
  weekday: "short",
});

const NUMBER_FORMAT = new Intl.NumberFormat("ca-ES");

export function intText(value: number): string {
  return NUMBER_FORMAT.format(Math.round(value));
}

/** Taxa per cada 1.000, amb coma decimal («1,2 ‰»). */
export function rateText(rate: number): string {
  return `${rate.toFixed(1).replace(".", ",")} ‰`;
}

export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

export function occurrencesText(count: number): string {
  return count === 1 ? "1 ocurrència" : `${intText(count)} ocurrències`;
}

/** Minuts des de mitjanit en hora local. */
export function minutesOfDay(iso: string): number {
  const [hour, minute] = MINUTE_FORMAT.format(new Date(iso)).split(":").map(Number);
  return (hour ?? 0) * 60 + (minute ?? 0);
}

export function daysBefore(day: string, days: number): string {
  const date = new Date(`${day}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() - days);
  return date.toISOString().slice(0, 10);
}

export function isoAgo(now: string, ms: number): string {
  return new Date(Date.parse(now) - ms).toISOString();
}

export function sinceText(since: string | null, now: string): string {
  if (!since) {
    return "ara";
  }
  const minutes = Math.max(1, Math.round((Date.parse(now) - Date.parse(since)) / 60_000));
  const duration = minutes < 60 ? `${minutes} min` : `${Math.round(minutes / 60)} h`;
  return `${TIME_FORMAT.format(new Date(since))} (fa ${duration})`;
}
