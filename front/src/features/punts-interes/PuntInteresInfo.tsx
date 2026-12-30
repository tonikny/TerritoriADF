import type { PuntInteresFeature } from "@territoriadf/contracts/puntsInteres";

import type { LatLon } from "@/map/core/types";
import { PuntInteresForm } from "./PuntInteresForm";
import { PuntInteresInfoView } from "./PuntInteresInfoView";

export function PuntInteresInfo({
  punt,
  canEdit,
  editing,
  setEditing,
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
  showRoute?: boolean | undefined;
  setShowRoute?: ((v: boolean) => void) | undefined;
  hasLocation?: boolean | undefined;
  ownPosition?: LatLon | null | undefined;
  showRouteButton?: boolean | undefined;
  onDeleted?: (() => void) | undefined;
}) {
  const [lon, lat] = punt.geometry.coordinates;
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
          lat={lat}
          lon={lon}
          punt={punt}
          onClose={() => setEditing(false)}
          onDeleted={onDeleted}
        />
      )}
    </div>
  );
}
