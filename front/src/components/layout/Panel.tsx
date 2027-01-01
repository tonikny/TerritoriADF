import type { ReactNode, Ref } from "react";
import { TabBar } from "./TabBar";
import { NodeHeader } from "./NodeHeader";
import { BottomSheet } from "./BottomSheet";
import { AdfHint } from "@/components/shared/AdfHint";
import { useLocalStorage } from "@/shared/hooks/useLocalStorage";
import { useMediaQuery } from "@/shared/hooks/useMediaQuery";
import { storageKey } from "@/utils/storageKeys";
import type { PanelTab, PanelNode, BottomSheetHandle } from "./types";

export type { PanelTab, BottomSheetHandle };

const ACTIVE_TAB_KEY = storageKey("active_tab");

/** Identificadors antics que ara viuen a «Activitat» o «Sistema». */
const LEGACY_TABS: Record<string, string> = {
  agenda: "activitat",
  mes: "sistema",
  usuaris: "sistema",
  config: "sistema",
  ajuda: "sistema",
};

function normalizeTabId(id: string | null): string | null {
  if (id === null) {
    return null;
  }
  return LEGACY_TABS[id] ?? id;
}

/** El mateix tall que el variant `tb` de Tailwind (`--breakpoint-tb` a `styles/index.css`). */
const WIDE_QUERY = "(min-width: 56rem)";

interface PanelProps {
  map: ReactNode;
  tabs: PanelTab[];
  node: PanelNode | null;
  sheetRef?: Ref<BottomSheetHandle>;
}

export function Panel({ map, tabs, node, sheetRef }: PanelProps) {
  const [storedTab, setStoredTab] = useLocalStorage<string | null>(ACTIVE_TAB_KEY, null);
  const normalizedTab = normalizeTabId(storedTab);
  const activeTab = tabs.some((t) => t.id === normalizedTab) ? normalizedTab! : (tabs[0]?.id ?? "");
  const setActiveTab = (id: string) => setStoredTab(id);
  const activeContent = tabs.find((t) => t.id === activeTab)?.content;
  // El contingut es munta en un sol contenidor: el lateral o el full inferior.
  // Amb tots dos al DOM, cada pestanya es muntava dos cops i les dues còpies
  // feien les seues consultes (per exemple, el seguiment d'un job d'OSM).
  const wide = useMediaQuery(WIDE_QUERY);

  return (
    <div id="app-shell" className="h-full w-full">
      {/* `h-full`: la mida la mana el contenidor (en pantalla completa, el
          viewport real), no una `100vh` fixa. */}
      <div className="flex h-full max-h-svh w-full overflow-hidden">
        <div id="map-container" className="flex-1 relative h-full min-w-0">
          {map}
        </div>
        {wide && (
          <aside className="relative z-10 w-95 shrink-0 bg-canvas border-l border-border rounded-l-xl overflow-hidden">
            {node ? (
              <NodeHeader
                title={node.title}
                onEdit={node.onEdit}
                onClose={node.onClose}
                editing={node.editing}
              />
            ) : (
              <TabBar tabs={tabs} activeId={activeTab} onSelect={setActiveTab} showLabels />
            )}
            <div className="h-[calc(100%-44px)] overflow-y-auto">
              {node ? node.content : activeContent}
            </div>
          </aside>
        )}
      </div>
      <AdfHint />
      {!wide && (
        <BottomSheet
          ref={sheetRef}
          key={node?.id ?? "none"}
          tabs={tabs}
          node={node}
          activeTab={activeTab}
          onSelectTab={setActiveTab}
        />
      )}
    </div>
  );
}
