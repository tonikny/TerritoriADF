import { lazy, Suspense } from "react";

import { loadAjudaTab, loadConfigTab, loadUsuarisTab } from "@/components/panel/tabModules";
import type { EngineChoice } from "@/map/core/engineSelection";
import type { EngineId } from "@/map/core/types";
import { CollapsibleSection } from "@/shared/ui/CollapsibleSection";
import { Glyph } from "@/shared/ui/Glyphs";

const UsuarisTab = lazy(() => loadUsuarisTab().then((m) => ({ default: m.UsuarisTab })));
const ConfigTab = lazy(() => loadConfigTab().then((m) => ({ default: m.ConfigTab })));
const AjudaTab = lazy(() => loadAjudaTab().then((m) => ({ default: m.AjudaTab })));

const LOADING = <p className="text-sm text-muted">Carregant…</p>;

/**
 * Pestanya «Sistema»: Usuaris, Ajustos i Ajuda en seccions plegables dins la
 * mateixa pàgina. Cada secció carrega el seu contingut sota demanda en obrir-se.
 */
export function SistemaTab({
  engine,
  engineChoice,
  onEngineChange,
}: {
  engine?: EngineId | undefined;
  engineChoice?: EngineChoice | undefined;
  onEngineChange?: ((choice: EngineChoice) => void) | undefined;
} = {}) {
  return (
    <div className="p-4">
      <h3 className="panel-title mb-3">Sistema</h3>
      <CollapsibleSection title="Usuaris" icon={<Glyph name="users" />}>
        <Suspense fallback={LOADING}>
          <UsuarisTab />
        </Suspense>
      </CollapsibleSection>
      <CollapsibleSection title="Ajustos" icon={<Glyph name="settings" />}>
        <Suspense fallback={LOADING}>
          <ConfigTab engine={engine} engineChoice={engineChoice} onEngineChange={onEngineChange} />
        </Suspense>
      </CollapsibleSection>
      <CollapsibleSection title="Ajuda" icon={<Glyph name="help" />}>
        <Suspense fallback={LOADING}>
          <AjudaTab />
        </Suspense>
      </CollapsibleSection>
    </div>
  );
}
