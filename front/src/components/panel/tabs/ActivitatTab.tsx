import { lazy, Suspense } from "react";
import { can } from "@territoriadf/contracts/permissions";

import { loadAgendaTab, loadFederacioTab, loadTasquesTab } from "@/components/panel/tabModules";
import { useAdf } from "@/contexts/AdfContext";
import { useAuth } from "@/contexts/AuthContext";
import { useAgenda } from "@/features/agenda/useAgenda";
import { useAgendaTasks } from "@/features/agenda/useAgendaTasks";
import { useMyFederation } from "@/features/federations/useFederations";
import { useLocalStorage } from "@/shared/hooks/useLocalStorage";
import { CollapsibleSection } from "@/shared/ui/CollapsibleSection";
import { Glyph } from "@/shared/ui/Glyphs";
import { upcomingRangeIso } from "@/utils/agenda/calendar";
import { storageKey } from "@/utils/storageKeys";

const AgendaTab = lazy(() => loadAgendaTab().then((m) => ({ default: m.AgendaTab })));
const TasquesTab = lazy(() => loadTasquesTab().then((m) => ({ default: m.TasquesTab })));
const FederacioTab = lazy(() => loadFederacioTab().then((m) => ({ default: m.FederacioTab })));

const LOADING = <p className="text-sm text-muted">Carregant…</p>;

function positiveCount(count: number): number | undefined {
  return count > 0 ? count : undefined;
}

/**
 * Pestanya «Activitat»: Agenda, Tasques i Comunicats federació en tres apartats
 * plegables de la mateixa jerarquia dins la mateixa pàgina. Cada apartat carrega
 * el contingut sota demanda en obrir-se. Comunicats federació només surt si
 * l'usuari pertany a una federació o és admin.
 */
export function ActivitatTab() {
  const { user } = useAuth();
  const { activeAdf } = useAdf();
  const isAdmin = user !== null && can(user.permissions, "manage_federations");
  const hasFederation = user !== null && (user.federation_id !== null || isAdmin);
  const unreadAnnouncements = useMyFederation().data?.unread_announcements ?? 0;
  const adfId = activeAdf?.id ?? null;
  const { from, to } = upcomingRangeIso();
  const upcomingEvents = useAgenda(adfId, from, to).events.length;
  const tasks = useAgendaTasks(adfId).tasks.length;
  const [storedSection] = useLocalStorage<string>(storageKey("activitat_seccio"), "agenda");

  return (
    <div className="p-4 agenda-view-bottom">
      <h3 className="panel-title mb-3">Activitat</h3>
      <CollapsibleSection
        title="Agenda"
        icon={<Glyph name="calendar" />}
        count={positiveCount(upcomingEvents)}
      >
        <Suspense fallback={LOADING}>
          <AgendaTab />
        </Suspense>
      </CollapsibleSection>
      <CollapsibleSection
        title="Tasques"
        icon={<Glyph name="report" />}
        count={positiveCount(tasks)}
      >
        <Suspense fallback={LOADING}>
          <TasquesTab />
        </Suspense>
      </CollapsibleSection>
      {hasFederation && (
        <CollapsibleSection
          title="Comunicats federació"
          icon={<Glyph name="megaphone" />}
          count={positiveCount(unreadAnnouncements)}
          defaultOpen={storedSection === "federacio"}
        >
          <Suspense fallback={LOADING}>
            <FederacioTab />
          </Suspense>
        </CollapsibleSection>
      )}
    </div>
  );
}
