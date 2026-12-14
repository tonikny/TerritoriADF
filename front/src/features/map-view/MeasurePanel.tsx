import { bearingLabel } from "@/map/core/bearing";
import {
  MEASURE_START_ICON_URL,
  MEASURE_TARGET_ICON_URL,
  USER_ICON_URL,
} from "@/map/shared/markerIcons";
import { ActionGlyph } from "@/shared/ui/Glyphs";
import type { MeasureEndpoint, MeasureState } from "./useMapBearing";

const legendClass = "text-xs font-semibold uppercase tracking-[0.08em] text-primary";

/**
 * Botons d'icona sense requadre: dins del panell només han de destacar al
 * passar-hi. `compact-tap` els manté a 32 px amb el dit; amb els 44 px de sèrie
 * el panell creixia molt al mòbil.
 */
const bareIconButtonClass =
  "compact-tap inline-flex min-h-8 min-w-8 items-center justify-center bg-transparent border-0 p-0 leading-none cursor-pointer text-muted hover:text-ink";

/** Què ha de fer l'usuari ara; `null` quan ja hi ha els dos punts. */
function hintFor(measure: MeasureState): string | null {
  if (measure.startMode === "gps" && !measure.from) {
    return "Encén el GPS per tenir l'inici.";
  }
  if (measure.endMode === "gps" && !measure.to) {
    return "Encén el GPS per tenir el final.";
  }
  if (!measure.from) {
    return "Toca el mapa per marcar l'inici.";
  }
  if (!measure.to) {
    return "Toca el mapa per marcar el final.";
  }
  return null;
}

function EndpointRow({ measure, endpoint }: { measure: MeasureState; endpoint: MeasureEndpoint }) {
  const isStart = endpoint === "start";
  const mode = isStart ? measure.startMode : measure.endMode;
  const point = isStart ? measure.from : measure.to;
  const gps = mode === "gps";
  const title = isStart
    ? "Fes servir la meva posició GPS com a inici"
    : "Fes servir la meva posició GPS com a final";

  return (
    <div className="flex items-center justify-between gap-2 leading-none">
      <span className="text-muted">{isStart ? "Inici" : "Final"}</span>
      <span className="flex min-w-0 items-center gap-1">
        {gps || point ? (
          // El mateix pin que surt al mapa: verd si l'extrem és el GPS, si no
          // el color del costat. No cal text, l'estat es veu.
          <img
            src={gps ? USER_ICON_URL : isStart ? MEASURE_START_ICON_URL : MEASURE_TARGET_ICON_URL}
            alt={gps ? "El meu GPS" : "Punt marcat"}
            className="h-5 w-auto opacity-[0.85]"
          />
        ) : (
          // Tres guions pintats: els de text es toquen a aquesta mida i semblen
          // un de llarg i un de curt.
          <span
            className="flex items-center gap-[3px] text-muted"
            role="img"
            aria-label="Sense punt"
          >
            <span className="h-[2px] w-[5px] rounded-full bg-current" />
            <span className="h-[2px] w-[5px] rounded-full bg-current" />
            <span className="h-[2px] w-[5px] rounded-full bg-current" />
          </span>
        )}
        <button
          type="button"
          className={bareIconButtonClass}
          onClick={() => measure.useOwnPosition(endpoint)}
          aria-label={title}
          title={title}
        >
          <ActionGlyph name="locate" />
        </button>
      </span>
    </div>
  );
}

/**
 * Panell de la mesura de rumb, enganxat a l'esquerra del botó de la regla.
 *
 * És petit a propòsit: diu en quin pas és l'usuari, deixa posar cada extrem al
 * GPS, esborrar-ho tot i tancar. Les xifres surten només aquí, no al mapa.
 */
export function MeasurePanel({ measure }: { measure: MeasureState }) {
  const hint = hintFor(measure);
  const label = measure.from && measure.to ? bearingLabel(measure.from, measure.to) : null;

  return (
    <div className="w-52 overflow-hidden rounded-lg border border-border-strong bg-white/95 text-sm leading-none shadow-panel">
      <div className="flex items-center gap-0.5 bg-warn/15 px-2 py-1">
        <p className={`${legendClass} m-0 mr-auto`}>Mesura</p>
        <button
          type="button"
          className={bareIconButtonClass}
          onClick={measure.clearPoints}
          aria-label="Esborra els dos punts"
          title="Esborra els dos punts"
        >
          <ActionGlyph name="trash" />
        </button>
        <button
          type="button"
          className={bareIconButtonClass}
          onClick={measure.toggle}
          aria-label="Tanca la mesura"
          title="Tanca la mesura"
        >
          <ActionGlyph name="close" />
        </button>
      </div>

      <div className="flex flex-col gap-1 px-2 pt-1.5 pb-1">
        <EndpointRow measure={measure} endpoint="start" />
        <EndpointRow measure={measure} endpoint="end" />

        {label && <p className="m-0 text-center text-base leading-none font-semibold">{label}</p>}
        {hint && (
          <p className="m-0 text-xs leading-tight text-muted/80" aria-live="polite">
            {hint}
          </p>
        )}
      </div>
    </div>
  );
}
