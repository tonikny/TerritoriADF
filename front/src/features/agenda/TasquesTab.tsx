import { can } from "@territoriadf/contracts/permissions";

import { useAdf } from "@/contexts/AdfContext";
import { useAuth } from "@/contexts/AuthContext";
import { roleToneFor } from "@/styles/uiStyles";
import { AgendaTasks } from "./AgendaTasks";

/** Tasques de l'ADF activa: qualsevol membre les veu i les marca; gestió les crea. */
export function TasquesTab() {
  const { user } = useAuth();
  const { activeAdf } = useAdf();

  if (!user) {
    return null;
  }

  if (!activeAdf) {
    return <p className="text-sm text-muted">Tria una ADF per veure'n les tasques.</p>;
  }

  const isForeignAdf = user.role !== "admin" && user.adf_id !== activeAdf.id;
  const canManage = can(user.permissions, "manage_agenda") && !isForeignAdf;

  return (
    <AgendaTasks
      key={activeAdf.id}
      adfId={activeAdf.id}
      canManage={canManage}
      canJoin={user.adf_id === activeAdf.id}
      tone={roleToneFor(user.role)}
      currentUserId={user.id}
    />
  );
}
