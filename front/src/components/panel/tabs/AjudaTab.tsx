import { useAppConfig } from "@/contexts/AppConfigContext";
import { useAuth } from "@/contexts/AuthContext";
import { CollapsibleSection } from "@/shared/ui/CollapsibleSection";
import { Glyph } from "@/shared/ui/Glyphs";
import { secondaryButtonClass } from "@/styles/uiStyles";
import { manualsForRole } from "@/utils/manuals";
import {
  hidrant_op_rev,
  hidrant_op_nrev,
  hidrant_nop_rev,
  hidrant_nop_nrev,
  hidrant_no_info,
} from "@/utils/hidrantIcons";

export function AjudaTab() {
  const { user } = useAuth();
  const { manualsUrl } = useAppConfig();
  const manuals = manualsForRole(user?.role, manualsUrl);
  const currentYear = new Date().getFullYear();
  const itemClass = "flex items-center gap-3.75 mb-2.5";
  const imgClass = "w-6.25 h-10.25 object-contain";

  return (
    <div className="p-4">
      <h3 className="panel-title mb-3">Ajuda</h3>

      {manuals.length > 0 && (
        <div className="border border-border rounded-lg p-3 mb-4 text-sm">
          <div className="font-semibold text-ink mb-1">Manuals d'ús</div>
          <p className="m-0 mb-2 text-muted">
            Consulta els passos i els botons del teu rol i dels rols que tens per sota.
          </p>
          <div className="flex flex-col gap-1.5">
            {manuals.map((manual) => (
              <a
                key={manual.file}
                href={manual.url}
                target="_blank"
                rel="noopener noreferrer"
                className={`${secondaryButtonClass} w-full`}
              >
                <Glyph name="help" size={16} />
                {manual.label}
              </a>
            ))}
          </div>
        </div>
      )}

      <CollapsibleSection title="Llegenda">
        <h4 className="mt-0 mb-2 text-base font-semibold text-ink">Hidrants</h4>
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
    </div>
  );
}
