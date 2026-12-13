import { useState } from "react";

import { secondaryTightClass } from "@/styles/uiStyles";
import { ActionGlyph } from "@/shared/ui/Glyphs";

import { useAdf } from "@/contexts/AdfContext";
import { OsmActionsBar } from "./OsmActionsBar";
import { OsmPendingSection } from "./OsmPendingSection";
import type { OsmRowActions } from "./OsmPendingRow";
import { groupPending, SECTION_ORDER, type SectionKey } from "./osmSections";
import { useOsmActions } from "./useOsmActions";
import { useOsmPending } from "./useOsmPending";
import { useOsmSelection } from "./useOsmSelection";

/**
 * Panell de canvis pendents d'OSM: consulta, selecció i accions viuen en hooks
 * propis; aquí només es compon la capçalera, la barra d'accions i les seccions
 * per estat. `docs/OSM_SYNC.md#4` descriu el comportament esperat.
 */
export function OsmSyncPanel({
  onSelectHidrant,
}: {
  onSelectHidrant?: ((id: string) => void) | undefined;
}) {
  const { activeAdf } = useAdf();
  const adfId = activeAdf?.id ?? null;
  const { pending, stats, isFetching, loadError } = useOsmPending(adfId);
  const selection = useOsmSelection(pending);
  const osm = useOsmActions();
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({});

  if (!activeAdf) {
    return null;
  }

  const loading = isFetching || osm.pullSyncPending;
  // Un push reprès (job actiu en obrir el panell) també bloqueja les accions:
  // el servidor respondria 409 a qualsevol push nou.
  const pushRunning = osm.pushProgress !== null;
  const actionsDisabled = osm.isPending || pushRunning;
  const hasItems = pending.length > 0;
  const hasSelected = selection.selectedIds.length > 0;
  const grouped = groupPending(pending);
  const progress = osm.pushProgress;
  const progressLabel = progress
    ? progress.total > 0
      ? `Pujant a OSM: ${progress.processed}/${progress.total} hidrants`
      : "Pujant a OSM…"
    : null;
  // Mateixa base per a la barra i per al text: si el job encara no sap quant
  // falta, la barra té el màxim a 1 i es queda a zero.
  const progressMax = Math.max(progress?.total ?? 0, 1);
  const percent = progress ? Math.min(100, (progress.processed / progressMax) * 100) : 0;

  // Les seccions amb items surten obertes per defecte.
  const isSectionOpen = (key: SectionKey) => openSections[key] ?? true;
  const toggleSectionOpen = (key: SectionKey) => {
    setOpenSections((prev) => ({ ...prev, [key]: !(prev[key] ?? true) }));
  };

  const rowActions: OsmRowActions = {
    disabled: actionsDisabled,
    onSelectHidrant: (id) => onSelectHidrant?.(id),
    onPush: (id) => {
      void osm.pushOne(id);
    },
    onPullFromOsm: (id, label) => {
      void osm.pullFromOsm(id, label);
    },
    onDiscard: (id, section, label) => {
      void osm.discardOne(id, section, label);
    },
    onPurge: (ids) => {
      void osm.purgeMissing(ids, selection.clear);
    },
  };

  return (
    <div className="border border-border-strong rounded-lg shadow-control overflow-hidden">
      {/* Capçalera */}
      <div className="p-3 bg-soft">
        <div className="flex items-center justify-between">
          <h4 className="m-0 text-sm font-semibold">Canvis pendents</h4>
          <button
            onClick={() => {
              void osm.pullSync(stats);
            }}
            disabled={loading || pushRunning}
            aria-label="Baixar d'OSM"
            className={`${secondaryTightClass} disabled:opacity-50`}
            title="Actualitza els hidrants sincronitzats des d'OSM. Els canvis locals es mantenen."
          >
            <ActionGlyph name="arrowDown" />
            OSM
          </button>
        </div>
        <p className="m-0 mt-1 text-xs text-muted">
          Actualitza els hidrants SYNCED des d'OSM. Els canvis locals no es perden.
        </p>
        {progressLabel && (
          <p role="status" className="m-0 mt-1 text-xs text-muted">
            {progressLabel}
          </p>
        )}
        {progress && (
          // La barra acompanya el text: de lluny es veu quant falta sense
          // llegir els números, i el lector de pantalla en té el valor.
          <div
            role="progressbar"
            aria-label="Progrés del push"
            aria-valuemin={0}
            aria-valuemax={progressMax}
            aria-valuenow={progress.processed}
            className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-border"
          >
            <div
              className="h-full rounded-full bg-primary transition-[width] duration-300"
              style={{ width: `${percent}%` }}
            />
          </div>
        )}
        {loadError && (
          <p role="alert" className="m-0 mt-1 text-xs text-alert">
            {loadError}
          </p>
        )}
      </div>

      {/* Contingut */}
      {loading && !hasItems ? (
        <div className="p-4 text-center text-muted text-sm">Carregant...</div>
      ) : !hasItems ? (
        <div className="p-4 text-center text-muted text-sm">No hi ha canvis pendents</div>
      ) : (
        <>
          {hasSelected && (
            <OsmActionsBar
              count={selection.selectedIds.length}
              disabled={actionsDisabled}
              onPush={() => {
                void osm.pushSelected(selection.selectedIds, selection.clear);
              }}
              onDiscard={() => {
                void osm.discardSelected(selection.selectedIds, selection.clear);
              }}
            />
          )}

          <div className="divide-y divide-border">
            {SECTION_ORDER.map((key) => (
              <OsmPendingSection
                key={key}
                section={key}
                items={grouped[key]}
                isOpen={isSectionOpen(key)}
                isSelected={selection.isSelected}
                allSelected={selection.allSelected}
                actions={rowActions}
                onToggleOpen={() => toggleSectionOpen(key)}
                onToggleItem={selection.toggle}
                onToggleAll={selection.toggleSection}
                onPurgeAll={() => {
                  void osm.purgeMissing(undefined, selection.clear);
                }}
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
}
