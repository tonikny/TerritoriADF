import type { MonitoringDailyPoint } from "@territoriadf/contracts/monitoring";

import { requireAuth, requirePermission } from "../../plugins/authorize.js";
import { subtractDays } from "../../services/monitoring/dates.js";

/** Dades d'usuaris i d'errors: cap memòria cau intermèdia. */
export const NO_STORE = { "Cache-Control": "no-store" };

/** Permís únic del monitoratge (admin global). */
export const monitoringGuard = [requireAuth, requirePermission("view_monitoring")];

/** Sèrie diària completa: els dies sense peticions hi surten a zero. */
export function dailySeries(
  rows: { day: string; count: number; errors: number }[],
  today: string,
  days: number,
): MonitoringDailyPoint[] {
  const byDay = new Map(rows.map((row) => [row.day, row]));

  return Array.from({ length: days }, (_, index) => {
    const day = subtractDays(today, days - 1 - index);
    const row = byDay.get(day);
    return { day, requests: row?.count ?? 0, errors: row?.errors ?? 0 };
  });
}
