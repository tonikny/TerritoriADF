import { NodeInfo } from "@/features/hidrants/NodeInfo";
import { IncidenciaInfo } from "@/features/incidencies/IncidenciaInfo";
import { PuntInteresInfo } from "@/features/punts-interes/PuntInteresInfo";
import { HidrantSyncActions } from "@/features/osm/HidrantSyncActions";
import { CreateNodePanel } from "@/components/panel/CreateNodePanel";
import { createTitle } from "@/components/panel/createTitle";
import type { useMapSheet } from "@/features/map-view/useMapSheet";
import type { LatLon } from "@/map/core/types";
import { emojiPrioritatIncidencia } from "@/utils/incidenciaConstants";
import { emojiIcona } from "@/utils/puntInteresConstants";

import type { PanelNode } from "./types";

/**
 * Contingut del bottomsheet segons què estigui obert: hidrant, incidència o
 * creació. És una funció i no un component perquè `Panel` espera una
 * descripció (`PanelNode`) i no un element.
 */
export function buildNodeSheet({
  sheet,
  canEdit,
  canEditPuntInteres,
  isAdmin,
  userAdfId,
  hasUser,
  ownPosition,
  showRoute,
  setShowRoute,
}: {
  sheet: ReturnType<typeof useMapSheet>;
  canEdit: boolean;
  /** L'usuari té `edit_punt_interes`; la propietat de l'ADF es comprova aquí. */
  canEditPuntInteres: boolean;
  isAdmin: boolean;
  /** ADF efectiva de l'usuari (respecta «veure com»); serveix per restringir
   * l'edició d'incidències a la seva ADF propietària. */
  userAdfId: number | null;
  hasUser: boolean;
  /** Posició pròpia mentre el GPS és actiu; dona la distància i el rumb a la fitxa. */
  ownPosition: LatLon | null;
  showRoute: boolean;
  setShowRoute: (value: boolean) => void;
}): PanelNode | null {
  const { selectedNode, selectedIncidencia, selectedPuntInteres, editing, creation, close } = sheet;

  if (selectedNode) {
    return {
      id: selectedNode.id,
      content: (
        <NodeInfo
          feature={selectedNode}
          canEdit={canEdit}
          syncActions={isAdmin ? <HidrantSyncActions feature={selectedNode} /> : undefined}
          editing={editing}
          setEditing={sheet.setEditing}
          draftPosition={sheet.draftPosition}
          setDraftPosition={sheet.setDraftPosition}
          showRoute={showRoute}
          setShowRoute={setShowRoute}
          hasLocation={!!ownPosition}
          ownPosition={ownPosition}
        />
      ),
      onClose: close,
      onEdit: canEdit ? sheet.toggleEditing : undefined,
      editing,
    };
  }

  if (selectedIncidencia) {
    // L'edició d'una incidència només és permesa a l'ADF que l'ha creada (o a
    // un admin). Les incidències PUBLICA d'altres ADFs són visibles però no
    // editables des de fora de la seva ADF.
    const incidenceCanEdit =
      isAdmin || (userAdfId !== null && userAdfId === selectedIncidencia.properties.adf_id);
    return {
      id: selectedIncidencia.id,
      title: `${emojiPrioritatIncidencia(selectedIncidencia.properties.prioritat)} ${selectedIncidencia.properties.titol}`,
      content: (
        <IncidenciaInfo
          key={selectedIncidencia.id}
          incidencia={selectedIncidencia}
          canEdit={incidenceCanEdit}
          editing={editing}
          setEditing={sheet.setEditing}
          draftPosition={sheet.incidenciaDraftPosition}
          setDraftPosition={sheet.setIncidenciaDraftPosition}
          showRoute={showRoute}
          setShowRoute={setShowRoute}
          hasLocation={!!ownPosition}
          ownPosition={ownPosition}
          showRouteButton={hasUser}
        />
      ),
      onClose: close,
      onEdit: incidenceCanEdit ? sheet.toggleEditing : undefined,
      editing,
    };
  }

  if (selectedPuntInteres) {
    const punt = selectedPuntInteres.properties;
    const puntCanEdit =
      canEditPuntInteres && (isAdmin || (userAdfId !== null && userAdfId === punt.adf_id));
    return {
      id: selectedPuntInteres.id,
      title: `${emojiIcona(punt.icona)} ${punt.titol}`,
      content: (
        <PuntInteresInfo
          key={selectedPuntInteres.id}
          punt={selectedPuntInteres}
          canEdit={puntCanEdit}
          editing={editing}
          setEditing={sheet.setEditing}
          draftPosition={sheet.puntInteresDraftPosition}
          setDraftPosition={sheet.setPuntInteresDraftPosition}
          showRoute={showRoute}
          setShowRoute={setShowRoute}
          hasLocation={!!ownPosition}
          ownPosition={ownPosition}
          showRouteButton={hasUser}
          onDeleted={close}
        />
      ),
      onClose: close,
      onEdit: puntCanEdit ? sheet.toggleEditing : undefined,
      editing,
    };
  }

  if (creation.position && creation.form && hasUser) {
    return {
      id: "create",
      title: createTitle(creation.form),
      content: (
        <CreateNodePanel
          form={creation.form}
          position={creation.position}
          setForm={creation.setForm}
          onClose={close}
          setNewNodePosition={creation.setPosition}
        />
      ),
      onClose: close,
    };
  }

  return null;
}
