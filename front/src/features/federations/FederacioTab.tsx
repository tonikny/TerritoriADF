import { useState } from "react";
import { can } from "@territoriadf/contracts/permissions";

import { useAuth } from "@/contexts/AuthContext";
import { selectClass } from "@/styles/uiStyles";
import { FederationAnnouncements } from "./FederationAnnouncements";
import { FederationsAdmin } from "./FederationsAdmin";
import { useFederationsAdmin } from "./useFederations";

/**
 * Panell de federació dins d'«Activitat». Un usuari amb federació hi veu els
 * comunicats; l'admin hi troba, a més, la gestió de federacions, ADFs i
 * membres i pot triar quina federació consulta als comunicats.
 */
export function FederacioTab() {
  const { user } = useAuth();
  const canAdmin = user !== null && can(user.permissions, "manage_federations");
  const federationsQuery = useFederationsAdmin(canAdmin);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  if (!user) {
    return null;
  }

  const federationId = user.federation_id;
  const canManageAnnouncements = can(user.permissions, "manage_federation_announcements");
  const announcementsTone =
    user.role === "admin" ? "admin" : user.role === "coordinador" ? "coord" : undefined;
  const federations = federationsQuery.data ?? [];
  const adminFederationId = canAdmin
    ? (federations.find((item) => item.id === selectedId)?.id ?? federations[0]?.id ?? null)
    : null;
  const adminFederation = federations.find((item) => item.id === adminFederationId) ?? null;

  return (
    <div className="p-4 space-y-6 agenda-view-bottom">
      {!canAdmin && federationId !== null && (
        <FederationAnnouncements
          federationId={federationId}
          canManage={canManageAnnouncements}
          tone={announcementsTone}
        />
      )}
      {adminFederationId !== null && (
        <div className="space-y-3">
          <label className="flex flex-col gap-1 text-sm text-muted">
            Federació dels comunicats
            <select
              value={adminFederationId}
              onChange={(event) => setSelectedId(Number(event.target.value))}
              className={selectClass}
            >
              {federations.map((federation) => (
                <option key={federation.id} value={federation.id}>
                  {federation.nom}
                </option>
              ))}
            </select>
          </label>
          <FederationAnnouncements
            federationId={adminFederationId}
            canManage={canManageAnnouncements}
            tone={announcementsTone}
            federation={
              adminFederation ? { nom: adminFederation.nom, adfs: adminFederation.adfs } : null
            }
          />
        </div>
      )}
      {canAdmin && <FederationsAdmin />}
      {!canAdmin && federationId === null && (
        <p className="text-sm text-muted">No pertanys a cap federació.</p>
      )}
    </div>
  );
}
