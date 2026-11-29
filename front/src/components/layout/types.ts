import type { ReactNode } from "react";

export interface PanelTab {
  id: string;
  icon: string;
  label: string;
  content: ReactNode;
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
