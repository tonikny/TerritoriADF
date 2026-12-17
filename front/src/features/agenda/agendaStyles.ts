import type { AgendaTipus } from "@territoriadf/contracts/agenda";

/** Punt de color de cada tipus d'activitat (tokens de la paleta). */
export const TIPUS_ACCENT: Record<AgendaTipus, string> = {
  guardia: "bg-primary",
  formacio: "bg-ok",
  assemblea: "bg-warn",
  manteniment: "bg-alert",
  altre: "bg-muted",
};
