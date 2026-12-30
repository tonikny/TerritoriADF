import type { PuntInteresFeature } from "@territoriadf/contracts/puntsInteres";

import type { LatLon } from "@/map/core/types";
import { PuntInteresForm } from "./PuntInteresForm";
import { PuntInteresInfoView } from "./PuntInteresInfoView";

export function PuntInteresInfo({
  punt,
  canEdit,
  editing,
  setEditing,
  draftPosition,
  setDraftPosition,
  showRoute,
  setShowRoute,
  hasLocation,
  ownPosition,
  showRouteButton,
  onDeleted,
}: {
  punt: PuntInteresFeature;
  canEdit: boolean;
  editing: boolean;
  setEditing: (v: boolean) => void;
  draftPosition?: LatLon | null | undefined;
  setDraftPosition?: ((position: LatLon | null) => void) | undefined;
  showRoute?: boolean | undefined;
  setShowRoute?: ((v: boolean) => void) | undefined;
  hasLocation?: boolean | undefined;
  ownPosition?: LatLon | null | undefined;
  showRouteButton?: boolean | undefined;
  onDeleted?: (() => void) | undefined;
}) {
  const [lon, lat] = punt.geometry.coordinates;
  const current = draftPosition ?? { lat, lon };
  return (
    <div className="p-3 flex flex-col gap-3">
      {!editing || !canEdit ? (
        <PuntInteresInfoView
          punt={punt}
          showRoute={showRoute}
          setShowRoute={setShowRoute}
          hasLocation={hasLocation}
          ownPosition={ownPosition}
          showRouteButton={showRouteButton}
        />
      ) : (
        <PuntInteresForm
          lat={current.lat}
          lon={current.lon}
          punt={punt}
          onClose={() => {
            setDraftPosition?.(null);
            setEditing(false);
          }}
          onDeleted={onDeleted}
        />
      )}
    </div>
  );
}
