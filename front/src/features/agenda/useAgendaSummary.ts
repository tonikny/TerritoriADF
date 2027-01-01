import { useQuery } from "@tanstack/react-query";

import type { AgendaSummary } from "@territoriadf/contracts/agenda";

import { useAuth } from "@/contexts/AuthContext";
import { queryKeys, viewerKey } from "@/shared/query/keys";
import { getAgendaSummary } from "./api";

/** Cada minut es refresquen els comptadors d'Agenda i Tasques mentre la pestanya és visible. */
const REFRESH_INTERVAL_MS = 60_000;
const EMPTY_SUMMARY: AgendaSummary = { upcoming_events: 0, pending_tasks: 0 };

/** Comptadors de la pestanya Activitat: esdeveniments del rang i tasques pendents. */
export function useAgendaSummary(adfId: number | null, from: string, to: string) {
  const { user } = useAuth();
  const query = useQuery({
    queryKey: queryKeys.agendaSummary(adfId, viewerKey(user), from, to),
    queryFn: ({ signal }) =>
      adfId === null ? Promise.resolve(EMPTY_SUMMARY) : getAgendaSummary(adfId, from, to, signal),
    enabled: adfId !== null && user !== null,
    refetchInterval: REFRESH_INTERVAL_MS,
  });

  return {
    upcomingEvents: query.data?.upcoming_events ?? 0,
    pendingTasks: query.data?.pending_tasks ?? 0,
  };
}
