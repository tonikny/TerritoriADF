import { memo, useCallback, useEffect, useRef, useState } from "react";
import type L from "leaflet";
import { Circle, Marker, Popup } from "react-leaflet";
import type { MapMarkerSpec } from "@/map/core/types";
import { useMarkerTitleReveal } from "@/map/shared/useMarkerTitleReveal";
import { toLeafletIcon } from "./icons";

/**
 * Memoïtzat: les especificacions ja venen memoïtzades de `useMapMarkers` i, si
 * el marcador es re-renderitza mentre s'arrossega (per exemple, quan el mapa es
 * mou), `setIcon` reinicia el gest i el drag es perd a mig camí.
 */
export const LeafletMarker = memo(function LeafletMarker({ spec }: { spec: MapMarkerSpec }) {
  const [markerElement, setMarkerElement] = useState<HTMLElement | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const attachMarker = useCallback((instance: L.Marker | null) => {
    markerRef.current = instance;
    setMarkerElement(instance?.getElement() ?? null);
  }, []);
  // Leaflet crea un element nou quan canvia la icona (`setIcon`): cal tornar a
  // enllaçar-hi els oients del títol complet.
  useEffect(() => {
    setMarkerElement(markerRef.current?.getElement() ?? null);
  }, [spec.icon, spec.selected]);
  useMarkerTitleReveal(markerElement);
  const position: [number, number] = [spec.position.lat, spec.position.lon];
  const circleCenter: [number, number] = spec.circle?.center
    ? [spec.circle.center.lat, spec.circle.center.lon]
    : position;
  const ringClassName = spec.selected ? spec.ringClassName : undefined;
  // En seleccionar una icona d'imatge passa a ser un divIcon amb l'anell a dins.
  const isHtmlIcon =
    spec.icon.kind === "html" || (Boolean(ringClassName) && spec.icon.kind === "image");
  // Leaflet només posa `alt` a les icones d'imatge. Amb una icona HTML (posició
  // pròpia, incidència o imatge amb anell) el nom accessible del botó surt del
  // `title`.
  const title = isHtmlIcon ? spec.label : undefined;

  return (
    <>
      {spec.circle && (
        <Circle
          center={circleCenter}
          radius={spec.circle.radiusMeters}
          interactive={false}
          pathOptions={{
            color: spec.circle.color,
            weight: spec.circle.weight ?? 1,
            fillColor: spec.circle.color,
            fillOpacity: spec.circle.fillOpacity ?? 0.08,
          }}
        />
      )}
      <Marker
        ref={attachMarker}
        position={position}
        icon={toLeafletIcon(spec.icon, ringClassName)}
        // Leaflet posa `role="button"` i `tabindex` a tots els marcadors: amb
        // `alt` el botó té nom, i un marcador decoratiu no entra al `Tab`.
        alt={spec.label ?? "Marcador del mapa"}
        title={title}
        keyboard={spec.interactive !== false}
        draggable={Boolean(spec.draggable)}
        interactive={spec.interactive !== false}
        zIndexOffset={spec.zIndex ?? 0}
        eventHandlers={{
          click: () => {
            if (spec.interactive !== false) {
              spec.onClick?.();
            }
          },
          dragend: (event) => {
            const marker = event.target as L.Marker;
            const latlng = marker.getLatLng();
            spec.onDragEnd?.({ lat: latlng.lat, lon: latlng.lng });
          },
        }}
      >
        {spec.popup ? <Popup offset={[0, 0]}>{spec.popup}</Popup> : null}
      </Marker>
    </>
  );
});
