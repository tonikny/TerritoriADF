import { useState } from "react";
import { can } from "@territoriadf/contracts/permissions";

import { useAuth } from "@/contexts/AuthContext";
import { selectClass } from "@/styles/uiStyles";
import { FederationAnnouncements } from "./FederationAnnouncements";
import { FederationsAdmin } from "./FederationsAdmin";
import { useFederationsAdmin } from "./useFederations";

/**
 * Panell de federació dins de «Més». Un usuari amb federació hi veu els
 * comunicats i les ADFs federades; l'admin hi troba, a més, la gestió de
 * federacions, ADFs i membres i pot triar quina federació consulta als
 * comunicats.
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
  const federations = federationsQuery.data ?? [];
  const adminFederationId =
    federationId === null && canAdmin
      ? (federations.find((item) => item.id === selectedId)?.id ?? federations[0]?.id ?? null)
      : null;

  return (
    <div className="p-4 space-y-6">
      {federationId !== null && (
        <FederationAnnouncements federationId={federationId} canManage={canManageAnnouncements} />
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
