import { MEASURE_START_ICON_URL, MEASURE_TARGET_ICON_URL } from "@/map/shared/markerIcons";
import { bearingLabel } from "@/map/core/bearing";
import { iconButtonClass } from "@/styles/uiStyles";
import { ActionGlyph } from "@/shared/ui/Glyphs";
import type { MeasureEndpoint, MeasureState } from "./useMapBearing";

const legendClass = "text-xs font-semibold uppercase tracking-[0.08em] text-primary";

/** Icona del punt al mapa, del mateix color: blau l'inici, vermell el final. */
function PointPin({ color }: { color: "start" | "end" }) {
  return (
    <img
      src={color === "start" ? MEASURE_START_ICON_URL : MEASURE_TARGET_ICON_URL}
      alt="Punt marcat"
      className="h-4 w-auto"
    />
  );
}

function EndpointValue({
  measure,
  endpoint,
}: {
  measure: MeasureState;
  endpoint: MeasureEndpoint;
}) {
  const mode = endpoint === "start" ? measure.startMode : measure.endMode;
  const point = endpoint === "start" ? measure.from : measure.to;

  if (mode === "gps") {
    return <span className="truncate">{point ? "El meu GPS" : "Esperant el GPS"}</span>;
  }
  return point ? <PointPin color={endpoint} /> : <span className="text-muted">Sense marcar</span>;
}

function EndpointRow({ measure, endpoint }: { measure: MeasureState; endpoint: MeasureEndpoint }) {
  const label = endpoint === "start" ? "Inici" : "Final";
  const title =
    endpoint === "start"
      ? "Fes servir la meva posició GPS com a inici"
      : "Fes servir la meva posició GPS com a final";

  return (
    <div className="flex items-center justify-between gap-2">
      <span className="text-muted">{label}</span>
      <span className="flex min-w-0 items-center gap-1">
        <EndpointValue measure={measure} endpoint={endpoint} />
        <button
          type="button"
          className={`${iconButtonClass} min-h-7 min-w-7`}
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
  const hint =
    measure.startMode === "gps" && !measure.from
      ? "Encén el GPS per tenir l'inici."
      : measure.endMode === "gps" && !measure.to
        ? "Encén el GPS per tenir el final."
        : !measure.from
          ? "Toca el mapa per marcar l'inici."
          : !measure.to
            ? "Toca el mapa per marcar el final."
            : null;
  const label = measure.from && measure.to ? bearingLabel(measure.from, measure.to) : null;

  return (
    <div className="w-52 rounded-lg border border-border-strong bg-white/95 p-2 text-sm shadow-panel">
      <div className="mb-1 flex items-center gap-1">
        <p className={`${legendClass} m-0 mr-auto`}>Mesura</p>
        <button
          type="button"
          className={`${iconButtonClass} min-h-7 min-w-7`}
          onClick={measure.clearPoints}
          aria-label="Esborra els dos punts"
          title="Esborra els dos punts"
        >
          <ActionGlyph name="trash" />
        </button>
        <button
          type="button"
          className={`${iconButtonClass} min-h-7 min-w-7`}
          onClick={measure.toggle}
          aria-label="Tanca la mesura"
          title="Tanca la mesura"
        >
          <ActionGlyph name="close" />
        </button>
      </div>

      <div className="flex flex-col gap-0.5">
        <EndpointRow measure={measure} endpoint="start" />
        <EndpointRow measure={measure} endpoint="end" />
      </div>

      {label && <p className="m-0 mt-1 text-base font-semibold">{label}</p>}
      {hint && <p className="m-0 mt-1 leading-tight text-muted">{hint}</p>}
    </div>
  );
}
