import { lazy, Suspense } from "react";
import { can } from "@territoriadf/contracts/permissions";

import { loadAgendaTab, loadFederacioTab } from "@/components/panel/tabModules";
import { useAuth } from "@/contexts/AuthContext";
import { useMyFederation } from "@/features/federations/useFederations";
import { useLocalStorage } from "@/shared/hooks/useLocalStorage";
import {
  segmentedControlClass,
  segmentedItemActiveClass,
  segmentedItemClass,
} from "@/styles/uiStyles";
import { storageKey } from "@/utils/storageKeys";

const AgendaTab = lazy(() => loadAgendaTab().then((m) => ({ default: m.AgendaTab })));
const FederacioTab = lazy(() => loadFederacioTab().then((m) => ({ default: m.FederacioTab })));

type Seccio = "agenda" | "federacio";

/**
 * Pestanya «Activitat»: agrupa l'Agenda de l'ADF i la Federació (comunicats i
 * gestió) amb un selector d'àmbit. El selector només surt si l'usuari pertany
 * a una federació o és admin; la resta veu directament l'Agenda.
 */
export function ActivitatTab() {
  const { user } = useAuth();
  const isAdmin = user !== null && can(user.permissions, "manage_federations");
  const hasFederation = user !== null && (user.federation_id !== null || isAdmin);
  const unreadAnnouncements = useMyFederation().data?.unread_announcements ?? 0;
  const [storedSection, setStoredSection] = useLocalStorage<Seccio>(
    storageKey("activitat_seccio"),
    "agenda",
  );
  const section: Seccio = hasFederation && storedSection === "federacio" ? "federacio" : "agenda";

  return (
    <div className="flex min-h-full flex-col">
      <div className="flex flex-wrap items-center justify-between gap-2 p-4 pb-0">
        <h3 className="panel-title m-0">Activitat</h3>
        {hasFederation && (
          <div className={segmentedControlClass} role="group" aria-label="Secció d'Activitat">
            <button
              type="button"
              aria-pressed={section === "agenda"}
              onClick={() => setStoredSection("agenda")}
              className={`${segmentedItemClass} ${
                section === "agenda" ? segmentedItemActiveClass : ""
              }`}
            >
              Agenda
            </button>
            <button
              type="button"
              aria-pressed={section === "federacio"}
              onClick={() => setStoredSection("federacio")}
              className={`${segmentedItemClass} ${
                section === "federacio" ? segmentedItemActiveClass : ""
              }`}
            >
              Federació
              {unreadAnnouncements > 0 && (
                <span
                  aria-label={`${unreadAnnouncements} comunicats nous`}
                  className="ml-1 rounded-full bg-primary px-1.5 py-0.5 text-xs font-semibold text-white"
                >
                  {unreadAnnouncements}
                </span>
              )}
            </button>
          </div>
        )}
      </div>
      <Suspense fallback={<p className="p-4 text-sm text-muted">Carregant…</p>}>
        {section === "agenda" ? <AgendaTab /> : <FederacioTab />}
      </Suspense>
    </div>
  );
}
