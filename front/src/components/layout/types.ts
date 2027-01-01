import type { ReactNode } from "react";

/**
 * Identificadors de les pestanyes del panell. La unió és l'única font: `buildTabs()`
 * només pot crear aquestes pestanyes i `TAB_GLYPHS` (a `TabBar`) n'ha de tenir la
 * icona de totes, així que la llista i el mapa de glifs no poden divergir.
 */
type PanelTabId = "mapa" | "activitat" | "seguiment" | "informes" | "sistema";

export interface PanelTab {
  id: PanelTabId;
  label: string;
  content: ReactNode;
  /** La pestanya ja reserva la zona segura inferior (p. ex. una barra sticky). */
  ownBottomInset?: boolean;
}

export interface PanelNode {
  id?: string | undefined;
  title?: string | undefined;
  content: ReactNode;
  onClose: () => void;
  onEdit?: (() => void) | undefined;
  editing?: boolean | undefined;
}

export interface BottomSheetHandle {
  close: () => void;
}
