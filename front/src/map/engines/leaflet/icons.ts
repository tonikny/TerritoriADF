import L from "leaflet";
import { ringHtml } from "@/map/shared/markerRing";
import type { MarkerIcon } from "@/map/core/types";

function imageIconHtml(
  icon: Extract<MarkerIcon, { kind: "image" }>,
  ringClassName: string,
): string {
  const [width, height] = icon.size;
  const shadow = icon.shadowUrl
    ? `<img src="${icon.shadowUrl}" alt="" draggable="false" style="position:absolute;left:0;top:0;width:${icon.shadowSize?.[0] ?? 41}px;height:${icon.shadowSize?.[1] ?? 41}px;pointer-events:none">`
    : "";
  return `${shadow}<img src="${icon.url}" alt="" draggable="false" style="position:absolute;left:0;top:0;width:${width}px;height:${height}px;pointer-events:none">${ringHtml(ringClassName, icon.anchor)}`;
}

/**
 * Converteix la icona neutral a una icona Leaflet. Si el marcador porta anell de
 * selecció, l'anell es pinta dins del mateix marcador perquè no es pugui
 * desplaçar respecte del pin; les imatges passen llavors a un `divIcon` amb
 * l'ombra i la imatge dins.
 */
export function toLeafletIcon(icon: MarkerIcon, ringClassName?: string): L.Icon | L.DivIcon {
  if (icon.kind === "image") {
    if (!ringClassName) {
      return L.icon({
        iconUrl: icon.url,
        iconSize: icon.size,
        iconAnchor: icon.anchor,
        shadowUrl: icon.shadowUrl,
        shadowSize: icon.shadowSize,
        popupAnchor: icon.popupAnchor ?? [0, -(icon.size[1] + 2)],
      });
    }
    return L.divIcon({
      className: "",
      html: imageIconHtml(icon, ringClassName),
      iconSize: icon.size,
      iconAnchor: icon.anchor,
      popupAnchor: icon.popupAnchor ?? [0, -(icon.size[1] + 2)],
    });
  }

  return L.divIcon({
    className: icon.className ?? "",
    html: ringClassName ? `${icon.html}${ringHtml(ringClassName, icon.anchor)}` : icon.html,
    iconSize: icon.size,
    iconAnchor: icon.anchor,
    popupAnchor: icon.popupAnchor ?? [0, -(icon.size[1] + 2)],
  });
}
