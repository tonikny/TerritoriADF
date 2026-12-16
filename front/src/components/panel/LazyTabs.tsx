import { lazy, Suspense, type ReactNode } from "react";
import { FlameSpinner } from "@/shared/ui/FlameSpinner";
import {
  loadAgendaTab,
  loadInformesTab,
  loadMesTab,
  loadOsmSyncPanel,
  loadSeguimentTab,
} from "./tabModules";

/**
 * Pestanyes carregades sota demanda. Només `MapaTab` (la pestanya per defecte)
 * viatja al bundle inicial; `InformesTab` arrossega les llistes, `MesTab`
 * agrupa Usuaris, Ajustos i Ajuda (carregats al seu torn quan s'obren) i
 * `OsmSyncPanel` tot el flux d'OSM, que qui obre el mapa al camp potser no farà
 * servir mai.
 *
 * Els mòduls exporten noms, no `default`; per això el `.then()` en comptes de
 * canviar l'export de cada feature (trencaria la frontera d'importació).
 * Els loaders i la precàrrega en segon pla viuen a `tabModules.ts`, perquè
 * `react-refresh` només admet fitxers que exportin components.
 */
export const OsmSyncPanel = lazy(() =>
  loadOsmSyncPanel().then((m) => ({ default: m.OsmSyncPanel })),
);
export const AgendaTab = lazy(() => loadAgendaTab().then((m) => ({ default: m.AgendaTab })));
export const SeguimentTab = lazy(() =>
  loadSeguimentTab().then((m) => ({ default: m.SeguimentTab })),
);
export const InformesTab = lazy(() => loadInformesTab().then((m) => ({ default: m.InformesTab })));
export const MesTab = lazy(() => loadMesTab().then((m) => ({ default: m.MesTab })));

/**
 * Frontera per pestanya: una pestanya lenta no buida les altres. El fallback
 * ocupa el mateix espai que el contingut (el contenidor del panell i del
 * bottomsheet tenen alçada fixa), així que no hi ha salt de disposició.
 */
export function TabBoundary({ children }: { children: ReactNode }) {
  return (
    <Suspense
      fallback={
        <div className="p-4 flex justify-center">
          <FlameSpinner />
        </div>
      }
    >
      {children}
    </Suspense>
  );
}
