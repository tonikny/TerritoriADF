import { useState } from "react";
import type { AgendaEvent } from "@territoriadf/contracts/agenda";

import { Glyph } from "@/shared/ui/Glyphs";
import { dangerButtonClass, secondaryButtonClass } from "@/styles/uiStyles";
import { TIPUS_LABELS, formatEventWhen, formatRecordatori } from "@/utils/agenda/calendar";

export function AgendaEventDetail({
  event,
  canEdit,
  sharedBy,
  onBack,
  onEdit,
  onDelete,
}: {
  event: AgendaEvent;
  canEdit: boolean;
  /** Nom de l'ADF creadora si l'esdeveniment és compartit per una altra ADF. */
  sharedBy: string | null;
  onBack: () => void;
  onEdit: () => void;
  onDelete: () => Promise<void>;
}) {
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <button type="button" onClick={onBack} className={secondaryButtonClass}>
          <Glyph name="chevron" size={16} className="rotate-180" />
          Tornar
        </button>
        {canEdit && (
          <div className="flex gap-2 rounded-md border border-coord-border bg-coord-soft p-1">
            <button type="button" onClick={onEdit} className={secondaryButtonClass}>
              <Glyph name="edit" size={16} />
              Edita
            </button>
          </div>
        )}
      </div>

      <div>
        <h4 className="m-0 text-base font-semibold text-ink">{event.titol}</h4>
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
        <dd className="m-0 text-ink">
          {event.visibilitat === "TOTES_ADFS" ? "Totes les ADFs" : "Només la meva ADF"}
        </dd>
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
        <div className="mt-1 rounded-lg border border-coord-border bg-coord-soft p-2">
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
