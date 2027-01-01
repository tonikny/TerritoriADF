import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { can } from "@territoriadf/contracts/permissions";
import type { Position } from "@territoriadf/contracts/tracking";

import { MapCanvas } from "@/features/map-view/MapCanvas";
import { Panel, type BottomSheetHandle } from "@/components/layout/Panel";
import { TrackingPopup } from "@/features/tracking/TrackingPopup";
import { buildNodeSheet } from "@/components/layout/buildNodeSheet";
import { FlameSpinner } from "@/shared/ui/FlameSpinner";
import { buildTabs } from "@/components/panel/PanelTabs";
import { prefetchLazyTabs } from "@/components/panel/tabModules";
import { prefetchTabData } from "@/components/panel/prefetchTabData";
import { viewerKey } from "@/shared/query/keys";
import { useAdf } from "@/contexts/AdfContext";
import { useAppConfig } from "@/contexts/AppConfigContext";
import { useAuth } from "@/contexts/AuthContext";
import { useMapBearing } from "@/features/map-view/useMapBearing";
import { useMapDeepLinks } from "@/features/map-view/useMapDeepLinks";
import { useMapEngine } from "@/features/map-view/useMapEngine";
import { useMapFocus } from "@/features/map-view/useMapFocus";
import { useMapLayers } from "@/features/map-view/useMapLayers";
import { useMapMarkers } from "@/features/map-view/useMapMarkers";
import { useMapRoute } from "@/features/map-view/useMapRoute";
import { useMapSheet } from "@/features/map-view/useMapSheet";
import { useMapTracking } from "@/features/tracking/useMapTracking";
import { useHidrantData } from "@/features/hidrants/useHidrantData";
import { useIncidencies } from "@/features/incidencies/useIncidencies";
import { usePuntsInteres } from "@/features/punts-interes/usePuntsInteres";
import { bearingPolylines, boundaryPolygons, routePolylines } from "@/map/core/builders";
import { fromLngLat } from "@/map/core/geometry";
import type { LatLon } from "@/map/core/types";
import { isRecentLongPress } from "@/map/shared/longPress";
import { useMaskedArea } from "@/map/shared/useMaskedArea";
import { getQueryParam } from "@/utils/urlParams";

export function MapPanel() {
  const { isLoading } = useAdf();

  if (isLoading) {
    return (
      <div className="flex justify-center items-center h-screen">
        <FlameSpinner size={32} label="Carregant les ADFs" />
      </div>
    );
  }

  return <MapPanelView />;
}

/**
 * Composició del mapa. El comportament viu als hooks (`hooks/map`), les
 * especificacions als builders (`map/core`) i la pintura a `MapCanvas`; aquí
 * només es connecten les dades amb els panells.
 */
function MapPanelView() {
  const { activeAdf, boundaryGeojson } = useAdf();
  const { user } = useAuth();

  // Les pestanyes no seleccionades es baixen en segon pla, així que obrir-ne una
  // no fa esperar la xarxa. Després dels chunks, quan el navegador torna a ser
  // ociós, es demanen les dades que cada pestanya necessitarà.
  const queryClient = useQueryClient();
  const viewer = user ? viewerKey(user) : null;
  const role = user?.role ?? null;
  const canSyncOsm = !!user && can(user.permissions, "sync_osm");
  const prefetchAdfId = activeAdf?.id ?? null;

  useEffect(() => {
    prefetchLazyTabs();
  }, []);

  useEffect(() => {
    // El senyal lliga la precàrrega al cicle de vida del panell: en desmuntar-lo o
    // canviar de visor o d'ADF s'avorta i no queden peticions amb les claus antigues.
    const controller = new AbortController();
    prefetchTabData({
      queryClient,
      viewer,
      role,
      canSyncOsm,
      adfId: prefetchAdfId,
      signal: controller.signal,
    });
    return () => controller.abort();
  }, [queryClient, viewer, role, canSyncOsm, prefetchAdfId]);

  const deepLinkNodeId = useMemo(() => getQueryParam("node"), []);
  const deepLinkIncidenciaId = useMemo(() => getQueryParam("incidencia"), []);
  const deepLinkPuntId = useMemo(() => getQueryParam("punt"), []);
  const hasDeepLink =
    deepLinkNodeId !== null || deepLinkIncidenciaId !== null || deepLinkPuntId !== null;

  const focus = useMapFocus({ adf: activeAdf, hasDeepLink });
  const engine = useMapEngine({
    view: focus.view,
    requestFocus: focus.requestFocus,
    clearFocus: focus.clearFocus,
  });
  const layers = useMapLayers();
  const tracking = useMapTracking({
    enabled: !!user,
    trackingVisible: layers.trackingVisible,
    requestFocus: focus.requestFocus,
  });

  const { maxHidrantMoveMeters } = useAppConfig();
  const {
    features,
    loading: loadingHidrants,
    loaded: hidrantsLoaded,
    error: hidrantsError,
  } = useHidrantData();
  const { features: incidenciaFeatures } = useIncidencies();
  const punts = usePuntsInteres();

  const sheet = useMapSheet({
    features,
    incidenciaFeatures,
    puntInteresFeatures: punts.features,
    user,
    activeAdf,
    boundaryGeojson,
    onFocus: focus.centerOn,
    requestFocus: focus.requestFocus,
  });

  useMapDeepLinks({
    nodeId: deepLinkNodeId,
    incidenciaId: deepLinkIncidenciaId,
    // Si encara no hi ha sessió, el deep link espera: l'API dels punts no és pública
    // i el primer intent rebria 401 i quedaria marcat com a fet.
    puntId: user ? deepLinkPuntId : null,
    features,
    incidenciaFeatures,
    puntInteresFeatures: punts.features,
    fetchPuntInteres: punts.getById,
    selectNode: sheet.selectNode,
    selectIncidencia: sheet.selectIncidencia,
    selectPuntInteres: sheet.selectPuntInteres,
  });

  const [showRoute, setShowRoute] = useState(false);
  // Avís d'ADF sense hidrants: es tanca per ADF i no torna a sortir fins a canviar-ne.
  const [emptyNoticeDismissedFor, setEmptyNoticeDismissedFor] = useState<number | null>(null);
  const sheetRef = useRef<BottomSheetHandle>(null);

  const routeTargetFeature =
    sheet.selectedNode ?? sheet.selectedIncidencia ?? sheet.selectedPuntInteres;
  const routeTarget = routeTargetFeature
    ? fromLngLat(
        routeTargetFeature.geometry.coordinates[0],
        routeTargetFeature.geometry.coordinates[1],
      )
    : null;

  const route = useMapRoute({
    enabled: !!user && showRoute && tracking.position !== null && routeTarget !== null,
    from: tracking.position,
    to: routeTarget,
    requestFocus: focus.requestFocus,
  });

  // Mesura de distància i rumb des de la posició pròpia fins a un punt del mapa.
  const bearing = useMapBearing({
    position: tracking.position,
    tracking: tracking.tracking,
    setTrackingEnabled: tracking.setTrackingEnabled,
  });
  const {
    active: measuring,
    start: measureStart,
    end: measureEnd,
    from: measureFrom,
    to: measureTo,
    mark: markMeasurePoint,
  } = bearing;
  const openCreation = sheet.creation.open;

  const masked = useMaskedArea(boundaryGeojson);

  // Estable perquè la memo dels marcadors només es refaci quan canvia el que es pinta.
  const renderTrackingPopup = useCallback(
    (username: string, position: Position) => (
      <TrackingPopup username={username} position={position} />
    ),
    [],
  );

  const markers = useMapMarkers({
    features,
    incidenciaFeatures,
    puntInteresFeatures: punts.features,
    positions: tracking.positions,
    ownPosition: tracking.position,
    accuracy: tracking.accuracy,
    maxMoveMeters: maxHidrantMoveMeters,
    selectedNodeId: sheet.selectedNode?.id ?? null,
    selectedIncidenciaId: sheet.selectedIncidencia?.id ?? null,
    selectedPuntInteresId: sheet.selectedPuntInteres?.id ?? null,
    editing: sheet.editing,
    draftPosition: sheet.draftPosition,
    incidenciaDraftPosition: sheet.incidenciaDraftPosition,
    puntInteresDraftPosition: sheet.puntInteresDraftPosition,
    creationPosition: sheet.creation.position,
    measuring,
    onMeasure: markMeasurePoint,
    measureStart,
    measureEnd,
    showHidrants: layers.hidrantsVisible,
    showIncidencies: layers.incidenciesVisible,
    showPuntsInteres: layers.puntsInteresVisible,
    showPuntsInteresTitols: layers.puntsInteresTitols,
    showIncidenciesTitols: layers.incidenciesTitols,
    zoom: (focus.view ?? focus.initialView).zoom,
    showTracking: !!user && layers.trackingVisible,
    canCreate: !!user,
    onSelectNode: sheet.selectNode,
    onSelectIncidencia: sheet.selectIncidencia,
    onSelectPuntInteres: sheet.selectPuntInteres,
    onDragNode: sheet.setDraftPosition,
    onDragIncidencia: sheet.setIncidenciaDraftPosition,
    onDragPuntInteres: sheet.setPuntInteresDraftPosition,
    onOpenCreate: openCreation,
    renderTrackingPopup,
  });

  const polygons = useMemo(
    () =>
      boundaryPolygons(masked, {
        adfId: activeAdf?.id ?? null,
        technicalLayerActive: layers.activeTechnicalLayer !== null,
      }),
    [masked, activeAdf?.id, layers.activeTechnicalLayer],
  );
  const polylines = useMemo(
    () => [...routePolylines(route), ...bearingPolylines(measureFrom, measureTo)],
    [route, measureFrom, measureTo],
  );

  /** Amb la mesura activa, el clic (o la pulsació llarga) fixa el punt final. */
  const handleMapClick = useCallback(
    (position: LatLon) => {
      if (isRecentLongPress()) {
        return;
      }
      if (measuring) {
        markMeasurePoint(position);
        return;
      }
      sheetRef.current?.close();
    },
    [measuring, markMeasurePoint],
  );

  const handleCreate = useCallback(
    (position: LatLon) => {
      if (measuring) {
        markMeasurePoint(position);
        return;
      }
      openCreation(position);
    },
    [measuring, markMeasurePoint, openCreation],
  );

  const canEdit = !!user && (user.role === "admin" || user.adf_id === activeAdf?.id);

  return (
    <Panel
      sheetRef={sheetRef}
      map={
        <MapCanvas
          username={user?.username ?? null}
          role={user?.role ?? null}
          engine={engine}
          focus={focus}
          layers={layers}
          tracking={tracking.tracking}
          onToggleTracking={tracking.toggleTracking}
          measure={bearing}
          markers={markers}
          polygons={polygons}
          polylines={polylines}
          loadingHidrants={loadingHidrants}
          hidrantsError={hidrantsError}
          hidrantsEmpty={
            layers.hidrantsVisible &&
            hidrantsLoaded &&
            features.length === 0 &&
            emptyNoticeDismissedFor !== (activeAdf?.id ?? null)
          }
          canSyncFromOsm={can(user?.permissions, "sync_osm")}
          canTrack={!!user}
          onMapClick={handleMapClick}
          onCreate={handleCreate}
          onDismissEmpty={() => setEmptyNoticeDismissedFor(activeAdf?.id ?? null)}
        />
      }
      tabs={buildTabs({
        features,
        puntInteresFeatures: punts.features,
        positions: tracking.positions,
        hasSession: !!user,
        onSelectNode: sheet.selectNode,
        onSelectIncidencia: sheet.selectIncidencia,
        onSelectPuntInteres: sheet.selectPuntInteres,
        onSelectHidrantById: sheet.selectNodeById,
        onCenterCoordinates: focus.centerOnCoordinates,
        engine: engine.engine,
        engineChoice: engine.choice,
        onEngineChange: engine.changeEngine,
      })}
      node={buildNodeSheet({
        sheet,
        canEdit,
        canEditPuntInteres: !!user && can(user.permissions, "edit_punt_interes"),
        isAdmin: user?.role === "admin",
        userAdfId: user?.adf_id ?? null,
        hasUser: !!user,
        ownPosition: tracking.position,
        showRoute,
        setShowRoute,
      })}
    />
  );
}
