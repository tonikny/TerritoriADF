import {
  PUNT_INTERES_ICONES,
  type PuntInteresIcona,
  type PuntInteresVisibilitat,
} from "@territoriadf/contracts/puntsInteres";

import type { IncidenciaOption } from "@/utils/incidenciaConstants";

const ICONA_LABELS: Record<PuntInteresIcona, string> = {
  "💧": "Aigua",
  "🤝": "Trobada",
  "📦": "Càrrega",
  "🛠️": "Taller",
  "🛤️": "Accés",
  "⚠️": "Risc",
  "🚧": "Obstacle",
  "🏠": "Refugi",
  "📡": "Comunicacions",
  "🚒": "Vehicle",
  "🅿️": "Aparcament",
  "📌": "Altre",
};

/**
 * Icones que l'usuari pot triar per a un punt d'interès. La llista surt del
 * contracte; l'etiqueta només és per a accessibilitat i tooltip.
 */
export const ICONES_PUNT_INTERES: IncidenciaOption<PuntInteresIcona>[] = PUNT_INTERES_ICONES.map(
  (value) => ({ value, label: ICONA_LABELS[value] }),
);

export const VISIBILITATS_PUNT_INTERES: IncidenciaOption<PuntInteresVisibilitat>[] = [
  { value: "ADF_PRIVADA", icon: "🔒", label: "Només la pròpia ADF" },
  { value: "TOTES_ADFS", icon: "👥", label: "Totes les ADFs" },
];

export function formatVisibilitatPuntInteres(visibilitat?: string | null): string {
  const option = VISIBILITATS_PUNT_INTERES.find((v) => v.value === visibilitat);
  return option ? `${option.icon} ${option.label}` : (visibilitat ?? "");
}
