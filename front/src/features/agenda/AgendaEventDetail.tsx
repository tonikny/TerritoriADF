import { useState } from "react";
import type { AgendaEvent } from "@territoriadf/contracts/agenda";

import { Glyph } from "@/shared/ui/Glyphs";
import { dangerButtonClass, roleSurfaceClass, secondaryButtonClass } from "@/styles/uiStyles";
import type { RoleTone } from "@/styles/uiStyles";
import {
  TIPUS_LABELS,
  VISIBILITAT_LABELS,
  formatEventWhen,
  formatRecordatori,
} from "@/utils/agenda/calendar";
import { FederacioBadge } from "./FederacioBadge";

export function AgendaEventDetail({
  event,
  canEdit,
  sharedBy,
  onBack,
  onEdit,
  onDelete,
  tone,
}: {
  event: AgendaEvent;
  canEdit: boolean;
  /** Nom de l'ADF creadora si l'esdeveniment és compartit per una altra ADF. */
  sharedBy: string | null;
  onBack: () => void;
  onEdit: () => void;
  onDelete: () => Promise<void>;
  /** To dels blocs de gestió: blau per a coordinació, vermell per a admin. */
  tone?: RoleTone | undefined;
}) {
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const actionSurface = tone ? roleSurfaceClass(tone) : "rounded-lg border border-border bg-soft";

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <button type="button" onClick={onBack} className={secondaryButtonClass}>
          <Glyph name="chevron" size={16} className="rotate-180" />
          Tornar
        </button>
        {canEdit && (
          <div className={`flex gap-2 p-1 ${actionSurface}`}>
            <button type="button" onClick={onEdit} className={secondaryButtonClass}>
              <Glyph name="edit" size={16} />
              Edita
            </button>
          </div>
        )}
      </div>

      <div>
        <div className="flex items-center gap-2 min-w-0">
          <h4 className="m-0 min-w-0 truncate text-base font-semibold text-ink">{event.titol}</h4>
          {event.visibilitat === "FEDERACIO" && <FederacioBadge />}
        </div>
        <p className="m-0 mt-1 text-sm text-muted">
          {formatEventWhen(event)} · {TIPUS_LABELS[event.tipus]}
        </p>
      </div>

      <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
        {event.lloc && (
          <>
            <dt className="text-muted">Lloc</dt>
            <dd className="m-0 text-ink">{event.lloc}</dd>
          </>
        )}
        <dt className="text-muted">Visibilitat</dt>
        <dd className="m-0 text-ink">{VISIBILITAT_LABELS[event.visibilitat]}</dd>
        {event.recordatori_minuts !== null && (
          <>
            <dt className="text-muted">Recordatori</dt>
            <dd className="m-0 text-ink">
              {formatRecordatori(event.recordatori_minuts)} · Telegram
            </dd>
          </>
        )}
        {sharedBy && (
          <>
            <dt className="text-muted">Compartit per</dt>
            <dd className="m-0 text-ink">{sharedBy}</dd>
          </>
        )}
      </dl>

      {event.descripcio && (
        <p className="m-0 text-sm text-ink whitespace-pre-wrap">{event.descripcio}</p>
      )}

      {canEdit && (
        <div className={`mt-1 p-2 ${actionSurface}`}>
          {confirming ? (
            <div className="flex flex-col gap-2">
              <p className="m-0 text-sm text-ink">Segur que vols esborrar aquest esdeveniment?</p>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={deleting}
                  onClick={() => {
                    setDeleting(true);
                    void onDelete().finally(() => setDeleting(false));
                  }}
                  className={`${dangerButtonClass} flex-1 disabled:opacity-70`}
                >
                  {deleting ? "Esborrant…" : "Sí, esborra"}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirming(false)}
                  className={`${secondaryButtonClass} flex-1`}
                >
                  Cancel·la
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirming(true)}
              className={secondaryButtonClass}
            >
              <Glyph name="trash" size={16} />
              Esborra
            </button>
          )}
        </div>
      )}
    </div>
  );
}
