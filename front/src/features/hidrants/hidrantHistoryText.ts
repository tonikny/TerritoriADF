// Textos de l'historial de revisions dels hidrants: el backend desa
// identificadors estables (accions en anglès, camps del formulari) i aquí es
// tradueixen per a la fitxa. És pur: la vista només decideix què pintar.
import type { AuditChange } from "@territoriadf/contracts/audit";

const ACTION_LABELS: Record<string, string> = {
  "hidrant.create": "Hidrant creat",
  "hidrant.update": "Hidrant actualitzat",
  "hidrant.delete": "Hidrant esborrat",
};

const FIELD_LABELS: Record<string, string> = {
  estat: "Estat",
  sync_status: "Sincronització",
  coordinates: "Posició",
  observacions: "Observacions",
  position: "Posició de l'hidrant",
  type: "Tipus",
  couplings: "Connexions",
  diameters: "Diàmetres",
  pressure: "Pressió",
  street: "Carrer",
  num: "Número",
  barri: "Barri",
  surveyDate: "Data de revisió",
};

/** Els estats de sincronització es mostren en català, no com a codi. */
const SYNC_STATUS_LABELS: Record<string, string> = {
  SYNCED: "Sincronitzat",
  MISSING_IN_OSM: "Ja no és a OSM",
  PENDING_CREATE: "Pendent de crear",
  PENDING_UPDATE: "Pendent d'actualitzar",
  PENDING_DELETE: "Pendent d'esborrar",
  CONFLICT: "Conflicte",
  ERROR: "Error",
  REVIEW: "Per revisar",
};

export function actionLabel(action: string): string {
  return ACTION_LABELS[action] ?? action;
}

function valueLabel(field: string, value: string | null): string {
  if (value === null || value === "") {
    return "—";
  }
  return field === "sync_status" ? (SYNC_STATUS_LABELS[value] ?? value) : value;
}

/** Una línia «Camp: abans → després». */
export function changeText(change: AuditChange): string {
  const label = FIELD_LABELS[change.field] ?? change.field;
  return `${label}: ${valueLabel(change.field, change.from)} → ${valueLabel(change.field, change.to)}`;
}
