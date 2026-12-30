import { useCallback, useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";

import type {
  PuntInteresCreate,
  PuntInteresFeature,
  PuntInteresUpdate,
} from "@territoriadf/contracts/puntsInteres";

import { useAdf } from "@/contexts/AdfContext";
import { useAuth } from "@/contexts/AuthContext";
import { apiErrorMessage } from "@/shared/api/client";
import { queryKeys, viewerKey } from "@/shared/query/keys";
import {
  createPuntInteres,
  deletePuntInteres,
  getPuntInteres,
  getPuntsInteres,
  toPuntInteresFeature,
  updatePuntInteres,
} from "./api";

/**
 * Punts d'interès de l'ADF activa (privats i compartits) i els `TOTES_ADFS`
 * d'altres ADFs, amb les mutacions. Només es demana amb sessió: l'API no és
 * pública.
 */
export function usePuntsInteres() {
  const { activeAdf } = useAdf();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const adfId = activeAdf?.id ?? null;
  const viewer = viewerKey(user);

  const listQuery = useQuery({
    queryKey: queryKeys.puntsInteres(adfId, viewer),
    queryFn: ({ signal }) =>
      adfId === null ? Promise.resolve([]) : getPuntsInteres(adfId, undefined, signal),
    enabled: adfId !== null && user !== null,
  });

  const features = useMemo<PuntInteresFeature[]>(
    () => (listQuery.data ?? []).map(toPuntInteresFeature),
    [listQuery.data],
  );

  const invalidate = useCallback(async () => {
    await queryClient.invalidateQueries({ queryKey: queryKeys.puntsInteresPrefix(adfId, viewer) });
  }, [adfId, viewer, queryClient]);

  /** Detall per a un enllaç `?punt=`: pot no ser a la llista de l'ADF activa. */
  const getPuntInteresById = useCallback(
    async (id: string): Promise<PuntInteresFeature | null> => {
      try {
        const punt = await queryClient.fetchQuery({
          queryKey: queryKeys.puntInteres(id, adfId, viewer),
          queryFn: ({ signal }) => getPuntInteres(id, signal),
          staleTime: 0,
        });
        return toPuntInteresFeature(punt);
      } catch {
        return null;
      }
    },
    [adfId, queryClient, viewer],
  );

  const create = useCallback(
    async (input: PuntInteresCreate) => {
      if (adfId === null) {
        throw new Error("No hi ha cap ADF activa");
      }
      const result = await createPuntInteres(adfId, { ...input, adf_id: adfId });
      await invalidate();
      return result;
    },
    [adfId, invalidate],
  );

  const update = useCallback(
    async (id: string, puntAdfId: number, input: PuntInteresUpdate) => {
      const result = await updatePuntInteres(id, puntAdfId, input);
      await invalidate();
      return result;
    },
    [invalidate],
  );

  const remove = useCallback(
    async (id: string, puntAdfId: number) => {
      await deletePuntInteres(id, puntAdfId);
      await invalidate();
    },
    [invalidate],
  );

  return {
    features,
    loading: adfId !== null && user !== null && (listQuery.isPending || listQuery.isFetching),
    error: listQuery.error
      ? apiErrorMessage(listQuery.error, "Error carregant els punts d'interès")
      : null,
    getById: getPuntInteresById,
    create,
    update,
    remove,
  };
}
