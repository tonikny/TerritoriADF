import { useCallback } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import { useAdf } from "@/contexts/AdfContext";
import { useAuth } from "@/contexts/AuthContext";
import type { SyncJob } from "@territoriadf/contracts/sync";

import { invalidateHidrantQueries } from "@/shared/query/invalidate";
import {
  discardOsmChanges,
  pullHydrantFromOsm,
  purgeMissingFromOsm,
  pushToOsm,
  syncAdfFromOsm,
} from "./api";
import { viewerKey } from "@/shared/query/keys";

/**
 * Accions d'OSM: canvien hidrants i el seu estat de sync, així que invaliden la
 * llista d'hidrants de l'ADF i els pendents. Els components no han de refrescar
 * res a mà.
 */
export function useOsmMutations() {
  const queryClient = useQueryClient();
  const { activeAdf } = useAdf();
  const { user } = useAuth();
  const adfId = activeAdf?.id ?? null;
  const viewer = viewerKey(user);

  const refresh = useCallback(
    () => invalidateHidrantQueries(queryClient, adfId, viewer),
    [queryClient, adfId, viewer],
  );

  const push = useMutation({
    mutationFn: (input: { ids: string[]; onProgress?: (job: SyncJob) => void }) =>
      pushToOsm(input.ids, input.onProgress),
    onSuccess: refresh,
  });
  const discard = useMutation({ mutationFn: discardOsmChanges, onSuccess: refresh });
  const pull = useMutation({ mutationFn: pullHydrantFromOsm, onSuccess: refresh });
  const purge = useMutation({
    mutationFn: (ids?: string[]) => purgeMissingFromOsm(adfId!, ids),
    onSuccess: refresh,
  });
  const pullSync = useMutation({
    mutationFn: () => syncAdfFromOsm(adfId!),
    onSuccess: refresh,
  });

  return {
    push,
    discard,
    pull,
    purge,
    pullSync,
    /** Refresca hidrants i pendents (p. ex. quan acaba un push reprès). */
    refresh,
    isPending:
      push.isPending ||
      discard.isPending ||
      pull.isPending ||
      purge.isPending ||
      pullSync.isPending,
  };
}
