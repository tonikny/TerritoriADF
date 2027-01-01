import type { HidrantFeature } from "@territoriadf/contracts/hidrants";
import type { IncidenciaFeature } from "@territoriadf/contracts/incidencies";
import type { PuntInteresFeature } from "@territoriadf/contracts/puntsInteres";
import {
  useHidrantFilters,
  useIncidenciaFilters,
  usePuntInteresFilters,
} from "@/hooks/useListFilters";
import { CollapsibleSection } from "@/shared/ui/CollapsibleSection";
import { HidrantList } from "@/components/lists/HidrantList";
import { IncidenciaList } from "@/components/lists/IncidenciaList";
import { PuntInteresList } from "@/components/lists/PuntInteresList";
import { useIncidenciaReport } from "@/features/incidencies/useIncidencies";

export function InformesTab({
  features,
  puntInteresFeatures,
  hasSession,
  onSelectNode,
  onSelectIncidencia,
  onSelectPuntInteres,
}: {
  features: HidrantFeature[];
  puntInteresFeatures: PuntInteresFeature[];
  hasSession: boolean;
  onSelectNode?: ((feature: HidrantFeature) => void) | undefined;
  onSelectIncidencia?: ((feature: IncidenciaFeature) => void) | undefined;
  onSelectPuntInteres?: ((feature: PuntInteresFeature) => void) | undefined;
}) {
  const hidrantFilters = useHidrantFilters(features);
  // L'informe porta les tancades; el filtre les amaga fins que es demanen.
  const incidenciaFilters = useIncidenciaFilters(useIncidenciaReport());
  const puntInteresFilters = usePuntInteresFilters(puntInteresFeatures);

  return (
    <div className="p-4">
      <h3 className="panel-title mb-3">Informes</h3>
      <CollapsibleSection title="Hidrants" count={hidrantFilters.filtered.length}>
        <HidrantList filters={hidrantFilters} onSelectNode={onSelectNode} />
      </CollapsibleSection>
      <CollapsibleSection title="Incidències" count={incidenciaFilters.filtered.length}>
        <IncidenciaList filters={incidenciaFilters} onSelectIncidencia={onSelectIncidencia} />
      </CollapsibleSection>
      {hasSession && (
        <CollapsibleSection title="Punts d'interès" count={puntInteresFilters.filtered.length}>
          <PuntInteresList filters={puntInteresFilters} onSelectPuntInteres={onSelectPuntInteres} />
        </CollapsibleSection>
      )}
    </div>
  );
}
