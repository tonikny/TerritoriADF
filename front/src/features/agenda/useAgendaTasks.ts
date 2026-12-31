import { useCallback } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";

import type { AgendaTaskCreate, AgendaTaskUpdate } from "@territoriadf/contracts/agenda";

import { useAdf } from "@/contexts/AdfContext";
import { useAuth } from "@/contexts/AuthContext";
import { apiErrorMessage } from "@/shared/api/client";
import { queryKeys, viewerKey } from "@/shared/query/keys";
import {
  createAgendaTask,
  deleteAgendaTask,
  getAgendaTasks,
  setAgendaTaskAssignee,
  setAgendaTaskDone,
  updateAgendaTask,
} from "./api";

/** Tasques de l'ADF activa. */
export function useAgendaTasks(adfId: number | null) {
  const { user } = useAuth();
  const viewer = viewerKey(user);
  const query = useQuery({
    queryKey: queryKeys.agendaTasks(adfId, viewer),
    queryFn: ({ signal }) => (adfId === null ? Promise.resolve([]) : getAgendaTasks(adfId, signal)),
    enabled: adfId !== null && user !== null,
  });

  return {
    tasks: query.data ?? [],
    loading: query.isPending || query.isFetching,
    error: query.error ? apiErrorMessage(query.error, "Error carregant les tasques") : null,
  };
}

/** Mutacions de les tasques; en desar o esborrar invaliden el prefix de l'ADF i visor. */
export function useAgendaTaskMutations() {
  const { activeAdf } = useAdf();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const adfId = activeAdf?.id ?? null;
  const viewer = viewerKey(user);

  const invalidate = useCallback(async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.agendaTasksPrefix(adfId, viewer) }),
      // El comptador de tasques pendents de la pestanya Activitat viu al prefix d'agenda.
      queryClient.invalidateQueries({ queryKey: queryKeys.agendaSummaryPrefix(adfId, viewer) }),
    ]);
  }, [adfId, viewer, queryClient]);

  const create = useCallback(
    async (input: AgendaTaskCreate) => {
      const result = await createAgendaTask({ ...input, adf_id: adfId ?? undefined });
      await invalidate();
      return result;
    },
    [adfId, invalidate],
  );

  const update = useCallback(
    async (id: string, input: AgendaTaskUpdate) => {
      if (adfId === null) {
        throw new Error("No hi ha cap ADF activa");
      }
      const result = await updateAgendaTask(id, adfId, input);
      await invalidate();
      return result;
    },
    [adfId, invalidate],
  );

  const toggle = useCallback(
    async (id: string, feta: boolean) => {
      if (adfId === null) {
        throw new Error("No hi ha cap ADF activa");
      }
      const result = await setAgendaTaskDone(id, adfId, feta);
      await invalidate();
      return result;
    },
    [adfId, invalidate],
  );

  const assignSelf = useCallback(
    async (id: string, assignat: boolean) => {
      if (adfId === null) {
        throw new Error("No hi ha cap ADF activa");
      }
      const result = await setAgendaTaskAssignee(id, adfId, assignat);
      await invalidate();
      return result;
    },
    [adfId, invalidate],
  );

  const remove = useCallback(
    async (id: string) => {
      if (adfId === null) {
        throw new Error("No hi ha cap ADF activa");
      }
      await deleteAgendaTask(id, adfId);
      await invalidate();
    },
    [adfId, invalidate],
  );

  return { create, update, toggle, assignSelf, remove };
}
