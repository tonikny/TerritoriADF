import type { ReactNode } from "react";
import type { HidrantFeature } from "@territoriadf/contracts/hidrants";
import { bearingLabel } from "@/map/core/bearing";
import type { LatLon } from "@/map/core/types";
import { getHidrantDisplayData, getHidrantImages } from "./hidrantDisplay";
import { HidrantImages } from "./HidrantImages";
import { QuickStatusButtons } from "./QuickStatusButtons";
import { HidrantActions } from "./HidrantActions";
import { HidrantHistory } from "./HidrantHistory";

export function HidrantInfoView({
  feature,
  canEdit,
  syncActions,
  showRoute,
  setShowRoute,
  hasLocation,
  ownPosition,
  showRouteButton,
  onQuickStatus,
}: {
  feature: HidrantFeature;
  canEdit: boolean;
  syncActions?: ReactNode;
  showRoute?: boolean | undefined;
  setShowRoute?: ((v: boolean) => void) | undefined;
  hasLocation?: boolean | undefined;
  /** Posició pròpia mentre el GPS és actiu: afegeix distància i rumb. */
  ownPosition?: LatLon | null | undefined;
  showRouteButton?: boolean | undefined;
  onQuickStatus: (isOperative: boolean) => void;
}) {
  const props = feature.properties;
  const displayData = getHidrantDisplayData(props.ui_fields);
  const [lon, lat] = feature.geometry.coordinates;
  const ownLabel = ownPosition ? bearingLabel(ownPosition, { lat, lon }) : null;

  return (
    <>
      <div className="flex flex-col items-center gap-3">
        <div className="flex gap-3 text-sm">
          <div className="flex flex-col items-end gap-y-1.5 text-muted">
            {displayData.map(({ label }) => (
              <span key={label}>{label}</span>
            ))}
          </div>
          <div className="flex flex-col items-start gap-y-1.5 text-ink">
            {displayData.map(({ label, value }) => (
              <span key={label}>{value}</span>
            ))}
          </div>
        </div>
        {ownLabel && <div className="text-xs text-muted">a {ownLabel}</div>}
        <HidrantImages images={getHidrantImages(props.osm_tags)} />
      </div>

      {props.service_tags?.observacions && (
        <div className="border border-border rounded-lg p-2">
          <div className="text-xs text-muted mb-1">Observacions</div>
          <div className="text-sm text-ink whitespace-pre-wrap">
            {props.service_tags.observacions}
          </div>
        </div>
      )}

      {syncActions}

      {canEdit && (
        <QuickStatusButtons
          onOperative={() => onQuickStatus(true)}
          onOutOfService={() => onQuickStatus(false)}
        />
      )}

      <HidrantActions
        feature={feature}
        showRouteButton={showRouteButton}
        showRoute={showRoute}
        setShowRoute={setShowRoute}
        hasLocation={hasLocation}
      />

      <HidrantHistory hidrantId={feature.id} />
    </>
  );
}
