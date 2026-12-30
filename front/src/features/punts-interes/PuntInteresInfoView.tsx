import type { PuntInteresFeature } from "@territoriadf/contracts/puntsInteres";

import { bearingLabel } from "@/map/core/bearing";
import type { LatLon } from "@/map/core/types";
import { NodeActions } from "@/shared/ui/NodeActions";
import {
  labelTipusPuntInteres,
  labelVisibilitatPuntInteres,
  emojiTipusPuntInteres,
  emojiVisibilitatPuntInteres,
} from "@/utils/puntInteresConstants";
import { getPuntInteresShareUrl } from "@/utils/urlParams";

function formatDate(dateStr: string): string {
  return new Date(dateStr).toLocaleString("ca-ES", {
    day: "2-digit",
    month: "2-digit",
    year: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function PuntInteresInfoView({
  punt,
  showRoute,
  setShowRoute,
  hasLocation,
  ownPosition,
  showRouteButton,
}: {
  punt: PuntInteresFeature;
  showRoute?: boolean | undefined;
  setShowRoute?: ((v: boolean) => void) | undefined;
  hasLocation?: boolean | undefined;
  ownPosition?: LatLon | null | undefined;
  showRouteButton?: boolean | undefined;
}) {
  const p = punt.properties;
  const [lon, lat] = punt.geometry.coordinates;
  const ownLabel = ownPosition ? bearingLabel(ownPosition, { lat, lon }) : null;
  const rows: Array<[string, string]> = [
    ["Tipus", `${emojiTipusPuntInteres(p.tipus)} ${labelTipusPuntInteres(p.tipus)}`],
    [
      "Visibilitat",
      `${emojiVisibilitatPuntInteres(p.visibilitat)} ${labelVisibilitatPuntInteres(p.visibilitat)}`,
    ],
    ["Creada", formatDate(p.creat_at)],
    ["Actualitzada", formatDate(p.actualitzat_at)],
  ];

  return (
    <>
      <div className="flex gap-3 text-sm">
        <div className="flex flex-col items-end gap-y-1.5 text-muted">
          {rows.map(([label]) => (
            <span key={label}>{label}</span>
          ))}
        </div>
        <div className="flex flex-col items-start gap-y-1.5 text-ink">
          {rows.map(([label, value]) => (
            <span key={label}>{value}</span>
          ))}
        </div>
      </div>

      {p.descripcio && (
        <div className="border border-border rounded-lg p-2">
          <div className="text-xs text-muted mb-1">Descripció</div>
          <div className="text-sm text-ink whitespace-pre-wrap">{p.descripcio}</div>
        </div>
      )}

      {ownLabel && <div className="text-xs text-muted">a {ownLabel}</div>}

      <NodeActions
        shareUrl={getPuntInteresShareUrl(p.id)}
        lat={lat}
        lon={lon}
        showRouteButton={showRouteButton}
        showRoute={showRoute}
        setShowRoute={setShowRoute}
        hasLocation={hasLocation}
      />
    </>
  );
}
