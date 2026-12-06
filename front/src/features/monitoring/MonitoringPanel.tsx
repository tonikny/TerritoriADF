import { can } from "@territoriadf/contracts/permissions";

import { useAuth } from "@/contexts/AuthContext";
import { MonitoringAccess } from "./MonitoringAccess";
import { MonitoringErrors } from "./MonitoringErrors";
import { MonitoringSummary } from "./MonitoringSummary";

/**
 * Secció de monitoratge d'Ajustos: errors, accessos i resum del servei.
 *
 * La porta és `view_monitoring` (només admin). El backend respon 403 igualment:
 * ací només s'estalvia ensenyar una secció que no es podria carregar.
 */
export function MonitoringPanel() {
  const { user } = useAuth();

  if (!can(user?.permissions, "view_monitoring")) {
    return null;
  }

  return (
    <div>
      <MonitoringErrors />
      <MonitoringAccess />
      <MonitoringSummary />
    </div>
  );
}
