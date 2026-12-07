// Dies en hora local d'Europa/Madrid: la clau de `request_stats`,
// `user_activity_daily` i de la retenció. Viure ací evita que el plugin de
// mètriques i el motor d'alertes en tinguin cadascun una còpia.

const DAY_FORMAT = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Madrid",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** `YYYY-MM-DD` en hora d'Europa/Madrid. */
export function dayOf(iso: string): string {
  return DAY_FORMAT.format(new Date(iso));
}

/** Data `YYYY-MM-DD` de fa `days` dies (sobre el calendari, no sobre mil·lisegons). */
export function subtractDays(day: string, days: number): string {
  const date = new Date(`${day}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() - days);
  return date.toISOString().slice(0, 10);
}
