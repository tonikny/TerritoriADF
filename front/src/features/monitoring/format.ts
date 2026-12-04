// Formats curts del panell de monitoratge. Són purs perquè es puguin provar
// sense pintar res: la resta del panell només decideix què es mostra.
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
