import { useEffect, useState } from "react";
import { useIncidencies } from "./useIncidencies";
import type {
  Incidencia,
  IncidenciaEvent,
  IncidenciaFeature,
} from "@territoriadf/contracts/incidencies";
import { IncidenciaInfoView } from "./IncidenciaInfoView";
import { IncidenciaEditForm } from "./IncidenciaEditForm";
import { useAuth } from "@/contexts/AuthContext";
import type { LatLon } from "@/map/core/types";
import { logError } from "@/utils/log";
import { usePreventLeave } from "@/hooks/usePreventLeave";

export const IncidenciaInfo = ({
  incidencia,
  showRoute,
  setShowRoute,
  hasLocation,
  ownPosition,
  showRouteButton,
  canEdit,
  editing,
  setEditing,
  draftPosition,
  setDraftPosition,
  className = "",
}: {
  incidencia: IncidenciaFeature;
  showRoute?: boolean | undefined;
  setShowRoute?: ((v: boolean) => void) | undefined;
  hasLocation?: boolean | undefined;
  /** Posició pròpia mentre el GPS és actiu: afegeix distància i rumb. */
  ownPosition?: LatLon | null;
  showRouteButton?: boolean | undefined;
  canEdit: boolean;
  editing: boolean;
  setEditing: (v: boolean) => void;
  draftPosition?: LatLon | null;
  setDraftPosition?: (v: LatLon | null) => void;
  className?: string;
}) => {
  const { getIncidencia, refresh } = useIncidencies();
  const { user } = useAuth();
  const [detail, setDetail] = useState<(Incidencia & { events: IncidenciaEvent[] }) | null>(null);
  const [loading, setLoading] = useState(true);
  const base: Incidencia = incidencia.properties;
  // L'edició només és permesa a l'ADF propietària de la incidència (o admin),
  // encara que el botó hagi aparegut per un càlcul global desfasat.
  const ownerCanEdit =
    !!user && (user.role === "admin" || (user.adf_id !== null && user.adf_id === base.adf_id));
  const effectiveCanEdit = canEdit && ownerCanEdit;

  usePreventLeave(editing);

  const loadDetail = async () => {
    try {
      setLoading(true);
      const data = await getIncidencia(base.id);
      setDetail(data);
    } catch (err) {
      logError("Error carregant incidència", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- càrrega asíncrona legítima
    void loadDetail();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [base.id]);

  const handleCancelEdit = () => {
    if (window.confirm("Hi ha canvis sense desar. Si tanques ara, es perdran. Vols continuar?")) {
      setDraftPosition?.(null);
      setEditing(false);
    }
  };

  return (
    <div className={`${className} p-3 flex flex-col gap-3`}>
      {!editing || !effectiveCanEdit ? (
        <IncidenciaInfoView
          incidencia={detail ?? base}
          events={detail?.events ?? []}
          loadingEvents={loading}
          showRoute={showRoute ?? false}
          setShowRoute={setShowRoute}
          hasLocation={hasLocation}
          ownPosition={ownPosition}
          showRouteButton={showRouteButton}
        />
      ) : (
        <IncidenciaEditForm
          incidencia={base}
          draftPosition={draftPosition ?? null}
          onDone={() => {
            setDraftPosition?.(null);
            setEditing(false);
            void loadDetail();
            void refresh();
          }}
          onCancel={handleCancelEdit}
        />
      )}
    </div>
  );
};
