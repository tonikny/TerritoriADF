import type { AccessEventResult, MonitoringIssueStatus } from "@territoriadf/contracts/monitoring";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { monitoringKeyPrefix, queryKeys } from "@/shared/query/keys";
import { getAccess, getIssueEvents, getIssues, getOverview, setIssueStatus } from "./api";

/**
 * Consultes del panell de monitoratge. Totes es disparen amb `enabled` quan la
 * secció s'obre: Ajustos no ha de demanar res que ningú no mirarà.
 */

export function useMonitoringOverview(days: 7 | 30, enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.monitoringOverview(days),
    queryFn: ({ signal }) => getOverview(days, signal),
    enabled,
  });
}

export function useMonitoringIssues(status: MonitoringIssueStatus | "all", enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.monitoringIssues(status),
    queryFn: ({ signal }) =>
      getIssues(status === "all" ? { limit: 50 } : { status, limit: 50 }, signal),
    enabled,
  });
}

export function useIssueEvents(id: number, enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.monitoringIssueEvents(id),
    queryFn: ({ signal }) => getIssueEvents(id, signal),
    enabled,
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
