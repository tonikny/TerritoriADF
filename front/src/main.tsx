import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import "@fontsource/barlow/latin-400.css";
import "@fontsource/barlow/latin-500.css";
import "@fontsource/barlow/latin-600.css";
import "@fontsource/ibm-plex-mono/latin-400.css";
import "@fontsource/ibm-plex-mono/latin-500.css";
import "./styles/index.css";
import "react-toastify/dist/ReactToastify.css";
import { getFontScale, setFontScale } from "./utils/fontScale";
import { applyAnnouncementLink } from "./features/federations/announcementLink";
import { clearLegacyEnginePreference, resolveEngineDecision } from "./map/core/engineSelection";
import { reportEngineUsage } from "./map/core/engineUsage";
import { ENGINE_LOADERS } from "./map/engines/registry";
import { AppErrorBoundary } from "./shared/errors/AppErrorBoundary";
import { installClientErrorReporting } from "./shared/errors/clientErrorReporter";

setFontScale(getFontScale());
applyAnnouncementLink();
clearLegacyEnginePreference();

/**
 * El motor triat comença a baixar abans que React munti el mapa, així la xarxa
 * se solapa amb el primer render i les consultes de sessió. És el mateix
 * `import()` que farà `registry.ts` (el mòdul queda a la caché de mòduls) i no
 * carrega res més que el motor que toca.
 *
 * El rebuig s'ignora a propòsit: sense aquest `catch`, un tall de xarxa o un
 * chunk que no arriba deixaria un `Uncaught (in promise)` a la consola. El
 * `lazy()` del mapa torna a demanar el mateix mòdul i és qui mostra l'error.
 */
const engineDecision = resolveEngineDecision();
ENGINE_LOADERS[engineDecision.engine]().catch(() => {});

// Quin motor s'ha resolt i per què, anònim i una vegada per càrrega (V4-20):
// és la dada que permet decidir el futur de Leaflet sense deduir-ho.
reportEngineUsage(engineDecision);

// Abans de muntar React: el que caigui durant el primer render també ha de
// poder arribar al backend.
installClientErrorReporting();

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <AppErrorBoundary>
      <App />
    </AppErrorBoundary>
  </React.StrictMode>,
);
