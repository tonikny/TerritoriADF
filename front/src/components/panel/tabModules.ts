/**
 * Loaders de les pestanyes que es carreguen sota demanda. Viuen fora de
 * `LazyTabs.tsx` perquè `react-refresh` només admet components en un fitxer
 * que exporti components.
 */
export const loadOsmSyncPanel = () => import("@/features/osm/OsmSyncPanel");
export const loadAgendaTab = () => import("@/features/agenda/AgendaTab");
export const loadTasquesTab = () => import("@/features/agenda/TasquesTab");
export const loadSeguimentTab = () => import("@/features/tracking/SeguimentTab");
export const loadActivitatTab = () => import("./tabs/ActivitatTab");
export const loadInformesTab = () => import("./tabs/InformesTab");
export const loadSistemaTab = () => import("./tabs/SistemaTab");
export const loadUsuarisTab = () => import("@/features/users/UsuarisTab");
export const loadFederacioTab = () => import("@/features/federations/FederacioTab");
export const loadConfigTab = () => import("./tabs/ConfigTab");
export const loadAjudaTab = () => import("./tabs/AjudaTab");

const PREFETCH_LOADERS = [
  loadAgendaTab,
  loadTasquesTab,
  loadActivitatTab,
  loadSeguimentTab,
  loadInformesTab,
  loadSistemaTab,
  loadOsmSyncPanel,
];

let prefetchStarted = false;

/**
 * Baixa els chunks de les pestanyes quan el navegador no té feina, en sèrie per
 * no competir amb el mapa ni amb les dades. El navegador deduplica els imports
 * pel mapa de mòduls, així que si l'usuari prem una pestanya abans que li toqui,
 * el `Suspense` reaprofita la petició en curs i no n'engega cap altra. Si un
 * mòdul falla (sense xarxa), s'atura i el `lazy()` el torna a demanar en obrir
 * la pestanya.
 */
export function prefetchLazyTabs() {
  if (prefetchStarted) {
    return;
  }
  prefetchStarted = true;

  const run = () => {
    void (async () => {
      for (const load of PREFETCH_LOADERS) {
        try {
          await load();
        } catch {
          return;
        }
      }
    })();
  };

  if (typeof window.requestIdleCallback === "function") {
    window.requestIdleCallback(run, { timeout: 2000 });
  } else {
    window.setTimeout(run, 1000);
  }
}
