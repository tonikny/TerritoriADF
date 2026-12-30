import type { PanelTab } from "@/components/layout/Panel";
import type { HidrantFeature } from "@territoriadf/contracts/hidrants";
import type { IncidenciaFeature } from "@territoriadf/contracts/incidencies";
import type { PuntInteresFeature } from "@territoriadf/contracts/puntsInteres";
import type { Position } from "@territoriadf/contracts/tracking";
import type { EngineId } from "@/map/core/types";
import type { EngineChoice } from "@/map/core/engineSelection";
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
  puntInteresFeatures,
  positions,
  hasSession,
  onSelectNode,
  onSelectIncidencia,
  onSelectPuntInteres,
  onSelectHidrantById,
  onCenterCoordinates,
  engine,
  engineChoice,
  onEngineChange,
}: {
  features: HidrantFeature[];
  puntInteresFeatures: PuntInteresFeature[];
  positions: Record<string, Position>;
  /** Sense sessió no hi ha Agenda (l'API demana autenticació). */
  hasSession: boolean;
  onSelectNode?: (feature: HidrantFeature) => void;
  onSelectIncidencia?: (feature: IncidenciaFeature) => void;
  onSelectPuntInteres?: (feature: PuntInteresFeature) => void;
  onSelectHidrantById?: (id: string) => void;
  onCenterCoordinates?: (coords: [number, number]) => void;
  engine?: EngineId;
  engineChoice?: EngineChoice;
  onEngineChange?: (choice: EngineChoice) => void;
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
            puntInteresFeatures={puntInteresFeatures}
            hasSession={hasSession}
            onSelectNode={onSelectNode}
            onSelectIncidencia={onSelectIncidencia}
            onSelectPuntInteres={onSelectPuntInteres}
          />
        </TabBoundary>
      ),
    },
    {
      id: "mes",
      label: "Més",
      content: (
        <TabBoundary>
          <MesTab engine={engine} engineChoice={engineChoice} onEngineChange={onEngineChange} />
        </TabBoundary>
      ),
    },
  );

  return tabs;
}
