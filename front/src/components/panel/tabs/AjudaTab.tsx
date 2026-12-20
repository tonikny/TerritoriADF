import { lazy, Suspense, useMemo, useState } from "react";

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
  const itemClass = "flex min-h-6 items-center gap-2.5 mb-1.5";
  const imgClass = "w-6 h-6 object-contain";
  const markerClass =
    "flex h-6 w-6 shrink-0 items-center justify-center [&>svg]:h-full [&>svg]:w-full";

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
          <div className={itemClass}>
            <img src={hidrant_op_rev} alt="Verd" className={imgClass} />
            <span className="text-sm">Operatiu (revisat {currentYear})</span>
          </div>
          <div className={itemClass}>
            <img src={hidrant_op_nrev} alt="Verd apagat" className={imgClass} />
            <span className="text-sm">Operatiu (no revisat {currentYear})</span>
          </div>
          <div className={itemClass}>
            <img src={hidrant_nop_rev} alt="Vermell" className={imgClass} />
            <span className="text-sm">Fora de servei (revisat {currentYear})</span>
          </div>
          <div className={itemClass}>
            <img src={hidrant_nop_nrev} alt="Vermell apagat" className={imgClass} />
            <span className="text-sm">Fora de servei (no revisat {currentYear})</span>
          </div>
          <div className={itemClass}>
            <img src={hidrant_no_info} alt="Negre" className={imgClass} />
            <span className="text-sm">Sense data de revisió coneguda</span>
          </div>
        </CollapsibleSection>

        <CollapsibleSection title="Incidències">
          {TIPUS_INCIDENCIA.map((tipus) => (
            <div key={tipus.value} className={itemClass}>
              <span
                className={markerClass}
                aria-hidden="true"
                dangerouslySetInnerHTML={{
                  __html: incidenciaMarkerSvg({
                    tipus: tipus.value,
                    precisio: "EXACTA",
                    color: "#475569",
                  }),
                }}
              />
              <span className="text-sm">{tipus.label}</span>
            </div>
          ))}
          <h5 className="mt-3 mb-1.5 text-sm font-semibold text-ink">Precisió</h5>
          <div className={itemClass}>
            <span
              className={markerClass}
              aria-hidden="true"
              dangerouslySetInnerHTML={{
                __html: incidenciaMarkerSvg({
                  tipus: "GENERICA",
                  precisio: "EXACTA",
                  color: "#475569",
                }),
              }}
            />
            <span className="text-sm">Punt exacte</span>
          </div>
          <div className={itemClass}>
            <span
              className={markerClass}
              aria-hidden="true"
              dangerouslySetInnerHTML={{
                __html: incidenciaMarkerSvg({
                  tipus: "GENERICA",
                  precisio: "AREA",
                  color: "#475569",
                }),
              }}
            />
            <span className="text-sm">Zona o municipi</span>
          </div>
          <h5 className="mt-3 mb-1.5 text-sm font-semibold text-ink">Prioritat</h5>
          {PRIORITATS_INCIDENCIA.map((prioritat) => (
            <div key={prioritat.value} className={itemClass}>
              <span className="flex w-6 shrink-0 justify-center">
                <span
                  className="block h-3.5 w-3.5 rounded-full"
                  aria-hidden="true"
                  style={{
                    backgroundColor: INCIDENCIA_PRIORITY_COLORS[prioritat.value],
                    backgroundImage: INCIDENCIA_PIN_GLOSS,
                  }}
                />
              </span>
              <span className="text-sm">{prioritat.label}</span>
            </div>
          ))}
        </CollapsibleSection>
      </div>

      <Suspense fallback={null}>
        {openManual && <ManualDialog manual={openManual} onClose={() => setOpenManual(null)} />}
      </Suspense>
    </div>
  );
}
