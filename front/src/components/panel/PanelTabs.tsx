import type { PanelTab } from "@/components/layout/Panel";
import type { HidrantFeature } from "@territoriadf/contracts/hidrants";
import type { IncidenciaFeature } from "@territoriadf/contracts/incidencies";
import type { Position } from "@territoriadf/contracts/tracking";
import type { EngineId } from "@/map/core/types";
import type { EnginePreference } from "@/map/core/engineSelection";
import { MapaTab } from "@/features/adfs/MapaTab";
import {
  AgendaTab,
  InformesTab,
  MesTab,
  OsmSyncPanel,
  SeguimentTab,
  TabBoundary,
} from "./LazyTabs";

export function buildTabs({
  features,
  positions,
  hasSession,
  onSelectNode,
  onSelectIncidencia,
  onSelectHidrantById,
  onCenterCoordinates,
  engine,
  enginePreference,
  onEngineChange,
}: {
  features: HidrantFeature[];
  positions: Record<string, Position>;
  /** Sense sessió no hi ha Agenda (l'API demana autenticació). */
  hasSession: boolean;
  onSelectNode?: (feature: HidrantFeature) => void;
  onSelectIncidencia?: (feature: IncidenciaFeature) => void;
  onSelectHidrantById?: (id: string) => void;
  onCenterCoordinates?: (coords: [number, number]) => void;
  engine?: EngineId;
  enginePreference?: EnginePreference;
  onEngineChange?: (preference: EnginePreference) => void;
}): PanelTab[] {
  const tabs: PanelTab[] = [
    {
      id: "mapa",
      label: "ADF",
      // El panell d'OSM té frontera pròpia: la resta de la pestanya (selecció
      // d'ADF, resum, mapa offline) es pinta sense esperar el seu chunk.
      content: (
        <MapaTab
          osmSyncPanel={
            <TabBoundary>
              <OsmSyncPanel onSelectHidrant={onSelectHidrantById} />
            </TabBoundary>
          }
        />
      ),
    },
  ];

  if (hasSession) {
    tabs.push({
      id: "agenda",
      label: "Agenda",
      ownBottomInset: true,
      content: (
        <TabBoundary>
          <AgendaTab />
        </TabBoundary>
      ),
    });
  }

  tabs.push(
    {
      id: "seguiment",
      label: "Seguiment",
      content: (
        <TabBoundary>
          <SeguimentTab positions={positions} onCenterCoordinates={onCenterCoordinates} />
        </TabBoundary>
      ),
    },
    {
      id: "informes",
      label: "Informes",
      content: (
        <TabBoundary>
          <InformesTab
            features={features}
            onSelectNode={onSelectNode}
            onSelectIncidencia={onSelectIncidencia}
          />
        </TabBoundary>
      ),
    },
    {
      id: "mes",
      label: "Més",
      content: (
        <TabBoundary>
          <MesTab
            engine={engine}
            enginePreference={enginePreference}
            onEngineChange={onEngineChange}
          />
        </TabBoundary>
      ),
    },
  );

  return tabs;
}
