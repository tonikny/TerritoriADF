import { lazy, Suspense, useMemo, useState, type ReactNode } from "react";
import type { IncidenciaPrecisio } from "@territoriadf/contracts/incidencies";

import { useAuth } from "@/contexts/AuthContext";
import { CollapsibleSection } from "@/shared/ui/CollapsibleSection";
import { Glyph } from "@/shared/ui/Glyphs";
import { secondaryButtonClass } from "@/styles/uiStyles";
import { manualForRole, type Manual } from "@/utils/manuals";
import { PRIORITATS_INCIDENCIA, TIPUS_INCIDENCIA } from "@/utils/incidenciaConstants";
import {
  INCIDENCIA_PIN_GLOSS,
  INCIDENCIA_PRIORITY_COLORS,
  incidenciaMarkerSvg,
} from "@/map/shared/markerIcons";

const INCIDENCIA_LEGEND_COLOR = "#475569";
const LEGEND_ICON_BOX = "flex h-8 w-8 shrink-0 items-center justify-center";

function LegendRow({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <div className="flex min-h-8 items-center gap-2.5 mb-1.5">
      {icon}
      <span className="text-sm">{children}</span>
    </div>
  );
}

function IncidenciaLegendIcon({
  tipus,
  precisio,
}: {
  tipus: string;
  precisio: IncidenciaPrecisio;
}) {
  return (
    <span
      className={`${LEGEND_ICON_BOX} [&>svg]:h-full [&>svg]:w-full`}
      aria-hidden="true"
      dangerouslySetInnerHTML={{
        __html: incidenciaMarkerSvg(tipus, precisio, INCIDENCIA_LEGEND_COLOR),
      }}
    />
  );
}

// El visor de Markdown (react-markdown) només cal quan s'obre un manual.
const ManualDialog = lazy(() =>
  import("./ManualDialog").then((module) => ({ default: module.ManualDialog })),
);
import {
  hidrant_op_rev,
  hidrant_op_nrev,
  hidrant_nop_rev,
  hidrant_nop_nrev,
  hidrant_no_info,
} from "@/utils/hidrantIcons";

export function AjudaTab() {
  const { user } = useAuth();
  const manual = useMemo(() => manualForRole(user?.role), [user?.role]);
  const [openManual, setOpenManual] = useState<Manual | null>(null);
  const currentYear = new Date().getFullYear();
  const hydrantLegend = [
    { icon: hidrant_op_rev, label: `Operatiu (revisat ${currentYear})` },
    { icon: hidrant_op_nrev, label: `Operatiu (no revisat ${currentYear})` },
    { icon: hidrant_nop_rev, label: `Fora de servei (revisat ${currentYear})` },
    { icon: hidrant_nop_nrev, label: `Fora de servei (no revisat ${currentYear})` },
    { icon: hidrant_no_info, label: "Sense data de revisió coneguda" },
  ];

  return (
    <div className="p-4">
      <h3 className="panel-title mb-3">Ajuda</h3>

      <div className="border border-border rounded-lg p-3 mb-4 text-sm">
        <div className="font-semibold text-ink mb-1">Manual d'ús</div>
        <p className="m-0 mb-2 text-muted">Obre el manual sense sortir de l'app.</p>
        <button
          type="button"
          onClick={() => setOpenManual(manual)}
          aria-haspopup="dialog"
          className={`${secondaryButtonClass} w-full`}
        >
          <Glyph name="help" size={16} />
          Obre el manual
        </button>
      </div>

      <div className="border border-border rounded-lg p-3 mb-4 text-sm">
        <div className="font-semibold text-ink mb-2">Llegenda</div>
        <CollapsibleSection title="Hidrants">
          {hydrantLegend.map((item) => (
            <LegendRow
              key={item.label}
              icon={<img src={item.icon} alt="" className="h-8 w-8 shrink-0 object-contain" />}
            >
              {item.label}
            </LegendRow>
          ))}
        </CollapsibleSection>

        <CollapsibleSection title="Incidències">
          {TIPUS_INCIDENCIA.map((tipus) => (
            <LegendRow
              key={tipus.value}
              icon={<IncidenciaLegendIcon tipus={tipus.value} precisio="EXACTA" />}
            >
              {tipus.label}
            </LegendRow>
          ))}
          <h5 className="mt-3 mb-1.5 text-sm font-semibold text-ink">Precisió</h5>
          <LegendRow icon={<IncidenciaLegendIcon tipus="GENERICA" precisio="EXACTA" />}>
            Punt exacte
          </LegendRow>
          <LegendRow icon={<IncidenciaLegendIcon tipus="GENERICA" precisio="AREA" />}>
            Zona o municipi
          </LegendRow>
          <h5 className="mt-3 mb-1.5 text-sm font-semibold text-ink">Prioritat</h5>
          {PRIORITATS_INCIDENCIA.map((prioritat) => (
            <LegendRow
              key={prioritat.value}
              icon={
                <span className={LEGEND_ICON_BOX}>
                  <span
                    className="block h-5 w-5 rounded-full"
                    aria-hidden="true"
                    style={{
                      backgroundColor: INCIDENCIA_PRIORITY_COLORS[prioritat.value],
                      backgroundImage: INCIDENCIA_PIN_GLOSS,
                    }}
                  />
                </span>
              }
            >
              {prioritat.label}
            </LegendRow>
          ))}
        </CollapsibleSection>
      </div>

      <Suspense fallback={null}>
        {openManual && <ManualDialog manual={openManual} onClose={() => setOpenManual(null)} />}
      </Suspense>
    </div>
  );
}
