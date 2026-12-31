import { useCallback } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";

import type { AgendaEventCreate, AgendaEventUpdate } from "@territoriadf/contracts/agenda";

import { useAdf } from "@/contexts/AdfContext";
import { useAuth } from "@/contexts/AuthContext";
import { apiErrorMessage } from "@/shared/api/client";
import { queryKeys, viewerKey } from "@/shared/query/keys";
import {
  createAgendaEvent,
  deleteAgendaEvent,
  getAgenda,
  setAgendaEventAttendee,
  updateAgendaEvent,
} from "./api";

/** Agenda de l'ADF activa dins un rang de dates. */
export function useAgenda(adfId: number | null, from: string, to: string) {
  const { user } = useAuth();
  const viewer = viewerKey(user);
  const query = useQuery({
    queryKey: queryKeys.agenda(adfId, viewer, from, to),
    queryFn: ({ signal }) =>
      adfId === null ? Promise.resolve([]) : getAgenda(adfId, from, to, signal),
    enabled: adfId !== null && user !== null,
  });

  return {
    events: query.data ?? [],
    loading: query.isPending || query.isFetching,
    error: query.error ? apiErrorMessage(query.error, "Error carregant l'agenda") : null,
  };
}

/** Mutacions de l'agenda; en desar o esborrar invaliden tot el prefix de l'ADF i visor. */
export function useAgendaMutations() {
  const { activeAdf } = useAdf();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const adfId = activeAdf?.id ?? null;
  const viewer = viewerKey(user);

  const invalidate = useCallback(async () => {
    await queryClient.invalidateQueries({ queryKey: queryKeys.agendaPrefix(adfId, viewer) });
  }, [adfId, viewer, queryClient]);

  const create = useCallback(
    async (input: AgendaEventCreate) => {
      const result = await createAgendaEvent({ ...input, adf_id: adfId ?? undefined });
      await invalidate();
      return result;
    },
    [adfId, invalidate],
  );

  const update = useCallback(
    async (id: string, input: AgendaEventUpdate) => {
      if (adfId === null) {
        throw new Error("No hi ha cap ADF activa");
      }
      const result = await updateAgendaEvent(id, adfId, input);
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
      await deleteAgendaEvent(id, adfId);
      await invalidate();
    },
    [adfId, invalidate],
  );

  const attendSelf = useCallback(
    async (id: string, assistent: boolean) => {
      const result = await setAgendaEventAttendee(id, assistent);
      await invalidate();
      return result;
    },
    [invalidate],
  );

  return { create, update, remove, attendSelf };
}
