import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import turfCircle from "@turf/circle";
import { Layer, Marker, Popup, Source } from "@vis.gl/react-maplibre";
import type { Marker as MaplibreMarkerInstance, Popup as MaplibrePopupInstance } from "maplibre-gl";
import type { MapMarkerSpec, MarkerIcon } from "@/map/core/types";
import { ringOffset } from "@/map/shared/markerRing";
import { useMarkerTitleReveal } from "@/map/shared/useMarkerTitleReveal";

function MarkerRing({ className, anchor }: { className: string; anchor: [number, number] }) {
  const [left, top] = ringOffset(anchor);
  return (
    <div className={className} style={{ position: "absolute", left, top, pointerEvents: "none" }} />
  );
}

function MarkerContent({
  icon,
  ringClassName,
}: {
  icon: MarkerIcon;
  ringClassName?: string | undefined;
}) {
  if (icon.kind === "image") {
    return (
      <span
        style={{
          position: "relative",
          display: "block",
          width: icon.size[0],
          height: icon.size[1],
        }}
      >
        {icon.shadowUrl && (
          <img
            src={icon.shadowUrl}
            alt=""
            draggable={false}
            style={{
              position: "absolute",
              left: 0,
              top: 0,
              width: icon.shadowSize?.[0] ?? 41,
              height: icon.shadowSize?.[1] ?? 41,
              pointerEvents: "none",
            }}
          />
        )}
        <img
          src={icon.url}
          alt=""
          draggable={false}
          style={{
            position: "absolute",
            left: 0,
            top: 0,
            width: icon.size[0],
            height: icon.size[1],
            pointerEvents: "none",
          }}
        />
        {ringClassName && <MarkerRing className={ringClassName} anchor={icon.anchor} />}
      </span>
    );
  }

  return (
    <div
      className={icon.className ?? ""}
      style={{
        position: "relative",
        width: icon.size[0],
        height: icon.size[1],
        pointerEvents: "none",
      }}
    >
      {/* Node estable: l'anell és un germà i en seleccionar no substituïm el DOM clicat. */}
      <div
        style={{ position: "absolute", inset: 0 }}
        dangerouslySetInnerHTML={{ __html: icon.html }}
      />
      {ringClassName && <MarkerRing className={ringClassName} anchor={icon.anchor} />}
    </div>
  );
}

function CircleShape({ spec }: { spec: MapMarkerSpec }) {
  const circle = spec.circle;
  const centerLon = circle?.center?.lon ?? spec.position.lon;
  const centerLat = circle?.center?.lat ?? spec.position.lat;
  const polygon = useMemo(() => {
    if (!circle) {
      return null;
    }
    return turfCircle([centerLon, centerLat], circle.radiusMeters / 1000, {
      steps: 48,
      units: "kilometers",
    });
  }, [circle, centerLon, centerLat]);

  if (!circle || !polygon) {
    return null;
  }

  const sourceId = `circle-${spec.id}`;
  return (
    <Source id={sourceId} type="geojson" data={polygon}>
      <Layer
        id={`${sourceId}-fill`}
        type="fill"
        paint={{
          "fill-color": circle.color,
          "fill-opacity": circle.fillOpacity ?? 0.08,
        }}
      />
      <Layer
        id={`${sourceId}-line`}
        type="line"
        paint={{ "line-color": circle.color, "line-width": circle.weight ?? 1 }}
      />
    </Source>
  );
}

export function MaplibreMarker({ spec }: { spec: MapMarkerSpec }) {
  const [popupOpen, setPopupOpen] = useState(false);
  const markerRef = useRef<MaplibreMarkerInstance>(null);
  const [markerElement, setMarkerElement] = useState<HTMLElement | null>(null);
  const popupRef = useRef<MaplibrePopupInstance>(null);

  // MapLibre crea el botó del marcador amb un nom genèric (en anglès). El `label`
  // del spec el substitueix, igual que l'`alt` de Leaflet. Cal un estat i no un
  // efecte sobre el ref: el marcador es crea quan el mapa ja és a punt, i el ref
  // no fa tornar a executar res.
  const attachMarker = useCallback((instance: MaplibreMarkerInstance | null) => {
    markerRef.current = instance;
    setMarkerElement(instance?.getElement() ?? null);
  }, []);

  const icon = spec.icon;
  const activate = useCallback(() => {
    if (spec.interactive === false) {
      return;
    }
    spec.onClick?.();
    if (spec.popup) {
      setPopupOpen(true);
    }
  }, [spec]);
  const interactive =
    spec.interactive !== false && (spec.onClick !== undefined || spec.popup !== undefined);
  useMarkerTitleReveal(markerElement);

  // El nom accessible i el teclat: els marcadors amb acció són botons que entren
  // al `Tab` i s'activen amb Enter o Espai, com a Leaflet. Els decoratius només
  // porten el nom descriptiu.
  useEffect(() => {
    if (!markerElement) {
      return;
    }
    if (spec.label) {
      markerElement.setAttribute("aria-label", spec.label);
    } else {
      markerElement.removeAttribute("aria-label");
    }
    if (interactive) {
      markerElement.setAttribute("role", "button");
      markerElement.setAttribute("tabindex", "0");
    } else {
      if (spec.label) {
        markerElement.setAttribute("role", "img");
      } else {
        markerElement.removeAttribute("role");
      }
      markerElement.removeAttribute("tabindex");
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        activate();
      }
    };
    markerElement.addEventListener("keydown", handleKeyDown);
    return () => markerElement.removeEventListener("keydown", handleKeyDown);
  }, [markerElement, spec.label, interactive, activate]);
  // MapLibre només admet ancoratges centrats; desplacem el marcador perquè
  // qualsevol `icon.anchor` (com la punta de la cua d'OwnTracks) quedi al punt.
  const offset: [number, number] = [
    icon.size[0] / 2 - icon.anchor[0],
    icon.size[1] / 2 - icon.anchor[1],
  ];

  // Clic fora del popup (i del seu marcador) per tancar-lo. MapLibre té
  // `closeOnClick`, però el clic del mateix marcador també arriba al mapa i el
  // tancaria tot just obrir-lo.
  useEffect(() => {
    if (!popupOpen) {
      return;
    }
    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Node)) {
        return;
      }
      if (popupRef.current?.getElement()?.contains(target)) {
        return;
      }
      if (markerRef.current?.getElement()?.contains(target)) {
        return;
      }
      setPopupOpen(false);
    };
    document.addEventListener("pointerdown", handlePointerDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
    };
  }, [popupOpen]);

  return (
    <>
      <CircleShape spec={spec} />
      <Marker
        ref={attachMarker}
        longitude={spec.position.lon}
        latitude={spec.position.lat}
        anchor="center"
        offset={offset}
        draggable={Boolean(spec.draggable)}
        style={{ zIndex: spec.zIndex ?? 0 }}
        onClick={activate}
        onDragEnd={(event) => {
          spec.onDragEnd?.({ lat: event.lngLat.lat, lon: event.lngLat.lng });
        }}
      >
        <MarkerContent icon={icon} ringClassName={spec.selected ? spec.ringClassName : undefined} />
      </Marker>
      {spec.popup && popupOpen && (
        <Popup
          ref={popupRef}
          longitude={spec.position.lon}
          latitude={spec.position.lat}
          anchor="bottom"
          offset={icon.popupAnchor ?? [0, -(icon.size[1] + 2)]}
          closeButton
          closeOnClick={false}
          onClose={() => setPopupOpen(false)}
        >
          {spec.popup}
        </Popup>
      )}
    </>
  );
}
