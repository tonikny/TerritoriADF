import type React from "react";
import { useState } from "react";
import { secondaryButtonClass } from "@/styles/uiStyles";

interface CreationSelectorProps {
  onSelectHidrant: () => void;
  onSelectIncidencia: () => void;
  onSelectPuntInteres: () => void;
  onClose: () => void;
}

type CardType = "hydrant" | "incidencia" | "punt-interes";

export const CreationSelector: React.FC<CreationSelectorProps> = ({
  onSelectHidrant,
  onSelectIncidencia,
  onSelectPuntInteres,
  onClose,
}) => {
  const [hoveredCard, setHoveredCard] = useState<CardType | null>(null);

  const cardClass = (type: CardType): string => {
    const isHovered = hoveredCard === type;
    const hoverClass = !isHovered
      ? "border-border bg-white"
      : type === "hydrant"
        ? "border-primary bg-primary/10 shadow-control"
        : type === "incidencia"
          ? "border-alert bg-alert/10 shadow-control"
          : "border-[#0e7490] bg-[#0e7490]/10 shadow-control";
    return `flex flex-col items-center p-3 rounded-lg border-2 cursor-pointer transition-all duration-200 ease-in-out flex-1 min-w-0 text-center ${hoverClass}`;
  };

  return (
    <div className="flex flex-col gap-4 p-[0.5rem_0]">
      <div className="text-muted text-sm mb-2 text-center">
        Què vols afegir en aquesta ubicació?
      </div>

      <div className="flex gap-2 w-full">
        {/* Card Hidrant */}
        <button
          type="button"
          className={cardClass("hydrant")}
          onMouseEnter={() => setHoveredCard("hydrant")}
          onMouseLeave={() => setHoveredCard(null)}
          onClick={onSelectHidrant}
        >
          <span className="text-[2.25rem] mb-1">📍</span>
          <strong className="text-sm text-ink mb-1">Nou Hidrant</strong>
          <span className="text-[11px] text-muted leading-[1.2]">
            Registra un hidrant amb dades tècniques.
          </span>
        </button>

        {/* Card Incidència */}
        <button
          type="button"
          className={cardClass("incidencia")}
          onMouseEnter={() => setHoveredCard("incidencia")}
          onMouseLeave={() => setHoveredCard(null)}
          onClick={onSelectIncidencia}
        >
          <span className="text-[2.25rem] mb-1">⚠️</span>
          <strong className="text-sm text-ink mb-1">Incidència</strong>
          <span className="text-[11px] text-muted leading-[1.2]">
            Reporta un foc, obstacle o anomalia.
          </span>
        </button>

        {/* Card Punt d'interès */}
        <button
          type="button"
          className={cardClass("punt-interes")}
          onMouseEnter={() => setHoveredCard("punt-interes")}
          onMouseLeave={() => setHoveredCard(null)}
          onClick={onSelectPuntInteres}
        >
          <span className="text-[2.25rem] mb-1">📌</span>
          <strong className="text-sm text-ink mb-1">Punt d'interès</strong>
          <span className="text-[11px] text-muted leading-[1.2]">
            Aigua, trobada, zona de càrrega…
          </span>
        </button>
      </div>

      <div className="flex justify-end mt-2">
        <button onClick={onClose} className={`${secondaryButtonClass} w-auto`}>
          Cancel·lar
        </button>
      </div>
    </div>
  );
};
