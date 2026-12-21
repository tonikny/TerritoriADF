import { memo } from "react";
import type L from "leaflet";
import { Circle, Marker, Popup } from "react-leaflet";
import type { MapMarkerSpec } from "@/map/core/types";
import { ringIcon, toLeafletIcon } from "./icons";

/**
 * Memoïtzat: les especificacions ja venen memoïtzades de `useMapMarkers` i, si
 * el marcador es re-renderitza mentre s'arrossega (per exemple, quan el mapa es
 * mou), `setIcon` reinicia el gest i el drag es perd a mig camí.
 */
export const LeafletMarker = memo(function LeafletMarker({ spec }: { spec: MapMarkerSpec }) {
  const position: [number, number] = [spec.position.lat, spec.position.lon];
  const circleCenter: [number, number] = spec.circle?.center
    ? [spec.circle.center.lat, spec.circle.center.lon]
    : position;
  // Leaflet només posa `alt` a les icones d'imatge. Amb una icona HTML (posició
  // pròpia, incidència) el nom accessible del botó surt del `title`.
  const title = spec.icon.kind === "html" ? spec.label : undefined;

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
      {spec.selected && spec.ringClassName && (
        <Marker
          position={position}
          icon={ringIcon(spec.ringClassName)}
          interactive={false}
          keyboard={false}
          zIndexOffset={(spec.zIndex ?? 0) + 1}
        />
      )}
      <Marker
        position={position}
        icon={toLeafletIcon(spec.icon)}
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
