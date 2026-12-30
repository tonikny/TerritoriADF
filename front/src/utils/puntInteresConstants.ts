import type {
  PuntInteresIcona,
  PuntInteresVisibilitat,
} from "@territoriadf/contracts/puntsInteres";

import type { IncidenciaOption } from "@/utils/incidenciaConstants";

/**
 * Icones que l'usuari pot triar per a un punt d'interès. El valor és l'emoji
 * (el mateix que valida el contracte); l'etiqueta només ajuda a triar-lo.
 */
export const ICONES_PUNT_INTERES: IncidenciaOption<PuntInteresIcona>[] = [
  { value: "💧", label: "Aigua" },
  { value: "🤝", label: "Trobada" },
  { value: "📦", label: "Càrrega" },
  { value: "🛠️", label: "Taller" },
  { value: "🛤️", label: "Accés" },
  { value: "⚠️", label: "Risc" },
  { value: "🚧", label: "Obstacle" },
  { value: "🏠", label: "Refugi" },
  { value: "📡", label: "Comunicacions" },
  { value: "🚒", label: "Vehicle" },
  { value: "🅿️", label: "Aparcament" },
  { value: "📌", label: "Altre" },
];

export const VISIBILITATS_PUNT_INTERES: IncidenciaOption<PuntInteresVisibilitat>[] = [
  { value: "ADF_PRIVADA", icon: "🔒", label: "Només la pròpia ADF" },
  { value: "TOTES_ADFS", icon: "👥", label: "Totes les ADFs" },
];

export function emojiIcona(value?: string | null): string {
  return ICONES_PUNT_INTERES.find((i) => i.value === value)?.value ?? "📌";
}

export function labelIcona(value?: string | null): string {
  return ICONES_PUNT_INTERES.find((i) => i.value === value)?.label ?? "Altre";
}

export function emojiVisibilitatPuntInteres(visibilitat?: string | null): string {
  return VISIBILITATS_PUNT_INTERES.find((v) => v.value === visibilitat)?.icon ?? "🔒";
}

export function labelVisibilitatPuntInteres(visibilitat?: string | null): string {
  return VISIBILITATS_PUNT_INTERES.find((v) => v.value === visibilitat)?.label ?? visibilitat ?? "";
}
