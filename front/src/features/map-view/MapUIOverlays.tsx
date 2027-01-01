import { BearingButton } from "./BearingButton";
import { FullscreenButton } from "./FullscreenButton";
import { MeasurePanel } from "./MeasurePanel";
import type { MeasureState } from "./useMapBearing";
import { LocateButton } from "./LocateButton";
import { MapLogo } from "./MapLogo";
import type { ReactNode } from "react";
import { OfflineNotice } from "./OfflineNotice";
import { ZoomDisplay } from "./ZoomDisplay";
import { MapScale } from "./MapScale";
import { MapAttribution } from "@/map/ui/MapAttribution";
import type { LatLon } from "@/map/core/types";
import { floatingButtonClass, controlContainerClass, controlItemClass } from "@/styles/uiStyles";
import { Glyph } from "@/shared/ui/Glyphs";

/** Fons translúcid de l'etiqueta del nom: blanc, blau o vermell segons el rol. */
function badgeToneClass(role: string | null): string {
  if (role === "admin") {
    return "border-red-700/40 bg-red-600/40 text-white/75";
  }
  if (role === "coordinador") {
    return "border-blue-700/40 bg-blue-600/30 text-white/75";
  }
  return "border-border/30 bg-white/30 text-ink/75";
}

interface MapUIOverlaysProps {
  /** Nom de la sessió; es mostra al mig de la part superior del mapa. */
  username: string | null;
  /** Rol efectiu de la sessió; tria el color de l'etiqueta del nom. */
  role: string | null;
  layers?: ReactNode;
  center: LatLon;
  zoom: number;
  tracking: boolean;
  onToggleTracking: () => void;
  /** Estat de la mesura de distància i rumb. */
  measure: MeasureState;
  loadingHidrants: boolean;
  hidrantsError: string | null;
  /** L'ADF s'ha carregat i no té cap hidrant a la base de dades. */
  hidrantsEmpty?: boolean | undefined;
  /** L'usuari pot baixar hidrants d'OSM (permís sync_osm). */
  canSyncFromOsm?: boolean | undefined;
  onDismissEmptyHidrants?: (() => void) | undefined;
  /** Atribucions del mapa, una per línia. Només s'usa amb MapLibre. */
  attributionLines?: string[] | undefined;
}

export function MapUIOverlays({
  username,
  role,
  layers,
  center,
  zoom,
  tracking,
  onToggleTracking,
  measure,
  loadingHidrants,
  hidrantsError,
  hidrantsEmpty,
  canSyncFromOsm,
  onDismissEmptyHidrants,
  attributionLines,
}: MapUIOverlaysProps) {
  return (
    <>
      <MapLogo />

      {username && (
        <div
          className={`absolute top-2 left-1/2 z-990 max-w-[45%] -translate-x-1/2 truncate rounded-lg border px-3 py-1.5 text-sm font-semibold shadow-control backdrop-blur-[2px] pointer-events-none select-none ${badgeToneClass(role)}`}
        >
          {username}
        </div>
      )}

      <div className={`${controlContainerClass} top-2 right-3 items-end gap-2`}>
        {layers && <div className={controlItemClass}>{layers}</div>}

        <div className={`${controlItemClass} relative`}>
          <BearingButton
            className={floatingButtonClass}
            active={measure.active}
            onToggle={measure.toggle}
          />
          {/* Enganxat a l'esquerra del botó: no mou la resta de controls. */}
          {measure.active && (
            <div className="absolute top-0 right-full mr-2">
              <MeasurePanel measure={measure} />
            </div>
          )}
        </div>

        <div className={controlItemClass}>
          <LocateButton
            className={floatingButtonClass}
            tracking={tracking}
            onToggle={onToggleTracking}
          />
        </div>

        <div className={controlItemClass}>
          <FullscreenButton />
        </div>
      </div>

      <div className={`${controlContainerClass} map-zoom-control`}>
        <MapScale center={center} zoom={zoom} />
        <div className={controlItemClass}>
          <ZoomDisplay zoom={zoom} />
        </div>
      </div>

      {attributionLines && <MapAttribution lines={attributionLines} />}

      {loadingHidrants && (
        <div className="absolute top-16 left-1/2 -translate-x-1/2 bg-white/80 px-4 py-2 rounded-lg z-990 shadow-control text-sm pointer-events-none">
          Actualitzant hidrants...
        </div>
      )}

      {!loadingHidrants && !hidrantsError && hidrantsEmpty && (
        <div className="absolute top-16 left-1/2 -translate-x-1/2 max-w-[90%] flex items-start gap-2 bg-white/90 pl-4 pr-1.5 py-2 rounded-lg z-990 shadow-control text-sm text-center">
          <span className="pointer-events-none">
            {canSyncFromOsm
              ? "Aquesta ADF encara no té cap hidrant registrat. Baixa'ls des de la pestanya ADF → botó «OSM»."
              : "Aquesta ADF encara no té cap hidrant registrat."}
          </span>
          <button
            onClick={onDismissEmptyHidrants}
            aria-label="Tancar avís"
            title="Tancar"
            className="pointer-events-auto shrink-0 bg-transparent border-0 p-0 px-1 leading-none text-muted hover:text-ink cursor-pointer text-sm"
          >
            <Glyph name="close" size={18} strokeWidth={2.2} />
          </button>
        </div>
      )}

      {hidrantsError && (
        <div
          role="alert"
          className="absolute top-24 left-1/2 -translate-x-1/2 bg-alert/90 text-white px-4 py-2 rounded-lg z-990 text-sm"
        >
          Error: {hidrantsError}
        </div>
      )}

      <OfflineNotice />
    </>
  );
}
