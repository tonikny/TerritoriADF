import type { PendingHidrant } from "@territoriadf/contracts/osm";

import { secondaryButtonClass } from "@/styles/uiStyles";
import { OsmPendingRow } from "./OsmPendingRow";
import type { OsmRowActions } from "./OsmPendingRow";
import { SECTION_CONFIG, type SectionKey } from "./osmSections";

/**
 * Secció col·lapsable per estat: capçalera amb comptador, ajut i la llista.
 * La purga massiva només té sentit a «Ja no són a OSM».
 */
export function OsmPendingSection({
  section,
  items,
  isOpen,
  isSelected,
  allSelected,
  actions,
  onToggleOpen,
  onToggleItem,
  onToggleAll,
  onPurgeAll,
}: {
  section: SectionKey;
  items: PendingHidrant[];
  isOpen: boolean;
  isSelected: (id: string) => boolean;
  allSelected: (ids: string[]) => boolean;
  actions: OsmRowActions;
  onToggleOpen: () => void;
  onToggleItem: (id: string) => void;
  onToggleAll: (ids: string[]) => void;
  onPurgeAll: () => void;
}) {
  if (items.length === 0) {
    return null;
  }
  const config = SECTION_CONFIG[section];
  const ids = items.map((h) => h.id);

  return (
    <div>
      <div className="flex items-center justify-between gap-2 px-3 py-1.5 bg-white hover:bg-soft">
        <button
          onClick={onToggleOpen}
          type="button"
          aria-expanded={isOpen}
          className="min-w-0 flex-1 flex items-center text-left cursor-pointer border-0 bg-transparent p-0"
        >
          <span className={`flex items-center gap-1.5 text-sm font-semibold ${config.color}`}>
            <span
              aria-hidden
              className={`text-xs transition-transform ${isOpen ? "rotate-90" : ""}`}
            >
              ▸
            </span>
            {config.label} ({items.length})
          </span>
        </button>
        {isOpen && section !== "MISSING_IN_OSM" && (
          <button
            type="button"
            onClick={() => onToggleAll(ids)}
            className="shrink-0 cursor-pointer border-0 bg-transparent p-0 text-xs text-muted hover:text-ink"
          >
            {allSelected(ids) ? "Desseleccionar tot" : "Sel·leccionar tot"}
          </button>
        )}
      </div>

      {isOpen && (
        <div className="px-3 py-1 text-xs text-muted bg-bg/50 border-t border-border">
          {config.hint}
          {section === "MISSING_IN_OSM" && (
            <button
              onClick={onPurgeAll}
              disabled={actions.disabled}
              className={`${secondaryButtonClass} ml-2 text-alert disabled:opacity-50`}
            >
              Esborrar-los tots
            </button>
          )}
        </div>
      )}

      {isOpen && (
        <div className="bg-bg">
          {items.map((h) => (
            <OsmPendingRow
              key={h.id}
              item={h}
              section={section}
              selected={isSelected(h.id)}
              actions={actions}
              onToggle={() => onToggleItem(h.id)}
            />
          ))}
        </div>
      )}
    </div>
  );
}
