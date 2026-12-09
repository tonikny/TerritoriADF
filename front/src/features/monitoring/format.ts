// Formats curts del panell de monitoratge. Són purs perquè es puguin provar
// sense pintar res: la resta del panell només decideix què es mostra.
import type {
  MapEngineId,
  MapEngineReason,
  MonitoringEngineUsage,
} from "@territoriadf/contracts/monitoring";

import { timeAgo } from "@/utils/timeAgo";

/** «fa 3 min» a partir d'un ISO; «—» quan no hi ha hora. */
export function agoText(iso: string | null | undefined): string {
  return iso ? timeAgo(Date.parse(iso)) : "—";
}

/** Hora local curta («19:42») a partir d'un ISO; «—» si no és una data. */
export function clockText(iso: string | null | undefined): string {
  if (!iso) {
    return "—";
  }
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return "—";
  }
  return date.toLocaleTimeString("ca-ES", {
    timeZone: "Europe/Madrid",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/** Durada en mil·lisegons, arrodonida: «12 ms». */
export function msText(ms: number): string {
  return `${Math.round(ms)} ms`;
}

/** Taxa per cada 1.000 peticions, amb coma decimal: «1,2 ‰». */
export function rateText(rate: number): string {
  return `${rate.toFixed(1).replace(".", ",")} ‰`;
}

/** Amplada de la barra proporcional, en % i amb un mínim visible. */
export function barWidth(value: number, max: number): string {
  if (max <= 0 || value <= 0) {
    return "0%";
  }
  return `${Math.max(2, Math.round((value / max) * 100))}%`;
}

/**
 * Agrupa l'ús de motors per motor, de més a menys, amb els motius de cadascun.
 * És el que pinta la secció «Motors de mapa» del resum (V4-20).
 */
export function engineTotals(rows: readonly MonitoringEngineUsage[]): {
  engine: MapEngineId;
  count: number;
  reasons: { reason: MapEngineReason; count: number }[];
}[] {
  const byEngine = new Map<
    MapEngineId,
    { engine: MapEngineId; count: number; reasons: { reason: MapEngineReason; count: number }[] }
  >();

  for (const row of rows) {
    const entry = byEngine.get(row.engine) ?? { engine: row.engine, count: 0, reasons: [] };
    entry.count += row.count;
    entry.reasons.push({ reason: row.reason, count: row.count });
    byEngine.set(row.engine, entry);
  }

  return [...byEngine.values()]
    .map((entry) => ({
      ...entry,
      reasons: entry.reasons.sort((a, b) => b.count - a.count),
    }))
    .sort((a, b) => b.count - a.count);
}

/**
 * Casos per cada 100 usuaris actius: «2,5 per cada 100 usuaris». És la xifra que
 * fa decidible el futur de Leaflet: els avisos són cars de comptar i poc fiables
 * com a mostra, però el nombre d'usuaris actius sí que és real (sortit de les
 * peticions autenticades). «—» sense cap usuari actiu: no hi ha denominador.
 */
export function perHundredText(cases: number, activeUsers: number): string {
  if (activeUsers <= 0) {
    return "—";
  }
  const rate = ((cases / activeUsers) * 100).toFixed(1).replace(".", ",");
  return `${rate} per cada 100 usuaris`;
}

/** Etiqueta de cada motor de mapa al panell. */
export const ENGINE_LABELS = {
  maplibre: "MapLibre",
  leaflet: "Leaflet",
} as const;

/** Etiqueta de cada motiu pel qual s'ha triat el motor. */
export const ENGINE_REASON_LABELS = {
  url: "URL",
  session_fallback: "sessió",
  preference: "preferència",
  webgl2: "WebGL2",
  "no-webgl2": "sense WebGL2",
  failure: "error fatal",
} as const;

/** Etiqueta curta de cada tipus d'event d'accés. */
export const ACCESS_KIND_LABELS = {
  login: "Entrada",
  logout: "Sortida",
  password_change: "Contrasenya",
  access_link: "Enllaç",
} as const;

/** Etiqueta i color de cada resultat d'accés. */
export const ACCESS_RESULT_LABELS = {
  ok: { label: "Correcte", className: "text-ok" },
  fail: { label: "Fallit", className: "text-alert" },
  blocked: { label: "Bloquejat", className: "text-warn" },
} as const;
