import { useState } from "react";
import { useQuery } from "@tanstack/react-query";

import { useAdf } from "@/contexts/AdfContext";
import { useAuth } from "@/contexts/AuthContext";
import { queryKeys, viewerKey } from "@/shared/query/keys";
import { getHidrantHistory } from "./api";
import { actionLabel, changeText } from "./hidrantHistoryText";

function formatDate(at: string): string {
  return new Date(at).toLocaleString("ca-ES", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/**
 * Secció plegable amb qui ha canviat el hidrant, quan i què. La consulta només
 * es fa en obrir-la: una fitxa oberta no ha de demanar l'historial de cada
 * hidrant que es mira.
 */
export function HidrantHistory({ hidrantId }: { hidrantId: string }) {
  const { user } = useAuth();
  const { activeAdf } = useAdf();
  const [open, setOpen] = useState(false);

  const adfId = activeAdf?.id ?? null;
  const history = useQuery({
    queryKey: queryKeys.hidrantHistory(hidrantId, adfId, viewerKey(user)),
    queryFn: ({ signal }) => {
      if (adfId === null) {
        return Promise.resolve({ items: [] });
      }
      return getHidrantHistory(hidrantId, adfId, signal);
    },
    enabled: open && Boolean(user) && adfId !== null,
  });

  // L'historial és per a qui té sessió: el backend respon 401 als anònims.
  if (!user) {
    return null;
  }

  return (
    <details
      className="border border-border rounded-lg p-2"
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary className="text-xs text-muted cursor-pointer select-none">
        Historial de revisions
      </summary>

      <div className="mt-2 flex flex-col gap-2">
        {history.isLoading && <div className="text-sm text-muted">Carregant historial...</div>}
        {history.isError && (
          <div className="text-sm text-alert">No s'ha pogut carregar l'historial.</div>
        )}
        {history.data?.items.length === 0 && (
          <div className="text-sm text-muted">Sense revisions registrades.</div>
        )}

        {history.data?.items.map((item) => (
          <div
            key={item.id}
            className="border-t border-border pt-2 text-sm first:border-0 first:pt-0"
          >
            <div className="flex justify-between gap-2">
              <span className="text-ink">{actionLabel(item.action)}</span>
              <span className="text-xs text-muted">{formatDate(item.at)}</span>
            </div>
            <div className="text-xs text-muted">{item.actor_name ?? item.actor_id}</div>
            {item.details && (
              <ul className="mt-1 flex flex-col gap-0.5 text-xs text-ink">
                {item.details.changes.map((change) => (
                  <li key={change.field}>{changeText(change)}</li>
                ))}
              </ul>
            )}
          </div>
        ))}
      </div>
    </details>
  );
}
