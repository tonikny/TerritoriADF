import type {
  PuntInteresTipus,
  PuntInteresVisibilitat,
} from "@territoriadf/contracts/puntsInteres";

import type { IncidenciaOption } from "@/utils/incidenciaConstants";

/** Tipus de punt d'interès amb la icona i l'etiqueta que es mostren a la UI. */
export const TIPUS_PUNT_INTERES: IncidenciaOption<PuntInteresTipus>[] = [
  { value: "acces", icon: "🛤️", label: "Accés" },
  { value: "aigua", icon: "💧", label: "Punt d'aigua" },
  { value: "carrega", icon: "📦", label: "Zona de càrrega" },
  { value: "trobada", icon: "🤝", label: "Punt de trobada" },
  { value: "taller", icon: "🛠️", label: "Taller" },
  { value: "risc", icon: "⚠️", label: "Risc" },
  { value: "altre", icon: "📌", label: "Altre" },
];

export const VISIBILITATS_PUNT_INTERES: IncidenciaOption<PuntInteresVisibilitat>[] = [
  { value: "ADF_PRIVADA", icon: "🔒", label: "Només la pròpia ADF" },
  { value: "TOTES_ADFS", icon: "👥", label: "Totes les ADFs" },
];

export function emojiTipusPuntInteres(tipus?: string | null): string {
  return TIPUS_PUNT_INTERES.find((t) => t.value === tipus)?.icon ?? "📌";
}

export function labelTipusPuntInteres(tipus?: string | null): string {
  return TIPUS_PUNT_INTERES.find((t) => t.value === tipus)?.label ?? tipus ?? "";
}

export function emojiVisibilitatPuntInteres(visibilitat?: string | null): string {
  return VISIBILITATS_PUNT_INTERES.find((v) => v.value === visibilitat)?.icon ?? "🔒";
}

export function labelVisibilitatPuntInteres(visibilitat?: string | null): string {
  return VISIBILITATS_PUNT_INTERES.find((v) => v.value === visibilitat)?.label ?? visibilitat ?? "";
}
