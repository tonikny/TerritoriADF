import type { AccessEventResult, MonitoringIssueStatus } from "@territoriadf/contracts/monitoring";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { monitoringKeyPrefix, queryKeys } from "@/shared/query/keys";
import { getAccess, getIssueEvents, getIssues, getOverview, setIssueStatus } from "./api";

/**
 * Consultes del panell de monitoratge. Totes es disparen amb `enabled` quan la
 * secció s'obre: Ajustos no ha de demanar res que ningú no mirarà.
 */

/**
 * Cada quant es torna a demanar el bloc obert. El backend calcula el resum a
 * cada petició, però el buffer s'aboca a la BD cada 60 s: refrescar més sovint
 * no ensenyaria res de nou i només faria trànsit. Amb el bloc plegat la consulta
 * ni s'observa (`enabled: false`), així que el temporitzador no arriba a córrer;
 * i amb la pestanya amagada tampoc, perquè `refetchIntervalInBackground` és fals.
 */
export const MONITORING_POLL_MS = 60_000;

export function useMonitoringOverview(days: 7 | 30, enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.monitoringOverview(days),
    queryFn: ({ signal }) => getOverview(days, signal),
    enabled,
    refetchInterval: MONITORING_POLL_MS,
  });
}

export function useMonitoringIssues(status: MonitoringIssueStatus | "all", enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.monitoringIssues(status),
    queryFn: ({ signal }) =>
      getIssues(status === "all" ? { limit: 50 } : { status, limit: 50 }, signal),
    enabled,
    refetchInterval: MONITORING_POLL_MS,
  });
}

export function useIssueEvents(id: number, enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.monitoringIssueEvents(id),
    queryFn: ({ signal }) => getIssueEvents(id, signal),
    enabled,
    refetchInterval: MONITORING_POLL_MS,
  });
}

export function useMonitoringAccess(
  filters: { result?: AccessEventResult; username?: string },
  enabled: boolean,
) {
  return useQuery({
    queryKey: queryKeys.monitoringAccess(filters.result ?? "all", filters.username ?? ""),
    queryFn: ({ signal }) => getAccess({ ...filters, limit: 50 }, signal),
    enabled,
    refetchInterval: MONITORING_POLL_MS,
  });
}

/** Marcar resolt o reobrir; invalida tot el monitoratge (el resum també canvia). */
export function useIssueStatusMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, status }: { id: number; status: MonitoringIssueStatus }) =>
      setIssueStatus(id, status),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: monitoringKeyPrefix });
    },
  });
}
