import { useState } from "react";
import type { AgendaEvent } from "@territoriadf/contracts/agenda";

import { Glyph } from "@/shared/ui/Glyphs";
import { iconButtonClass, roleSurfaceClass, secondaryButtonClass } from "@/styles/uiStyles";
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
  currentUserId,
  onBack,
  onEdit,
  onDelete,
  onToggleAttendance,
  tone,
}: {
  event: AgendaEvent;
  canEdit: boolean;
  /** Nom de l'ADF creadora si l'esdeveniment és compartit per una altra ADF. */
  sharedBy: string | null;
  /** Persona de la sessió: decideix si el botó d'assistència afegeix o treu. */
  currentUserId: string;
  onBack: () => void;
  onEdit: () => void;
  onDelete: () => Promise<void>;
  onToggleAttendance: (assistent: boolean) => Promise<void>;
  /** To de les accions de gestió: blau per a coordinació, vermell per a admin. */
  tone?: RoleTone | undefined;
}) {
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const joined = event.assistents.some((assistent) => assistent.id === currentUserId);
  const manageSurface = tone ? `p-1 ${roleSurfaceClass(tone)}` : "";

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <button type="button" onClick={onBack} className={secondaryButtonClass}>
          <Glyph name="chevron" size={16} className="rotate-180" />
          Tornar
        </button>
        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => void onToggleAttendance(!joined)}
            className={iconButtonClass}
            aria-label={joined ? `Em trec de «${event.titol}»` : `M'afegeixo a «${event.titol}»`}
            title={joined ? "Em trec" : "M'afegeixo"}
          >
            <Glyph name={joined ? "userMinus" : "userPlus"} size={16} />
          </button>
          {canEdit && !confirming && (
            <div className={`flex shrink-0 gap-1.5 ${manageSurface}`}>
              <button
                type="button"
                onClick={onEdit}
                className={iconButtonClass}
                aria-label={`Edita «${event.titol}»`}
                title={`Edita «${event.titol}»`}
              >
                <Glyph name="edit" size={16} />
              </button>
              <button
                type="button"
                onClick={() => setConfirming(true)}
                className={iconButtonClass}
                aria-label={`Esborra «${event.titol}»`}
                title={`Esborra «${event.titol}»`}
              >
                <Glyph name="trash" size={16} />
              </button>
            </div>
          )}
          {canEdit && confirming && (
            <div className={`flex shrink-0 flex-col gap-1 ${manageSurface}`}>
              <button
                type="button"
                disabled={deleting}
                onClick={() => {
                  setDeleting(true);
                  void onDelete().finally(() => setDeleting(false));
                }}
                className={`${secondaryButtonClass} disabled:opacity-70`}
              >
                {deleting ? "Esborrant…" : "Sí, esborra"}
              </button>
              <button
                type="button"
                onClick={() => setConfirming(false)}
                className={secondaryButtonClass}
              >
                Cancel·la
              </button>
            </div>
          )}
        </div>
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
        {event.assistents.length > 0 && (
          <>
            <dt className="text-muted">Assistents</dt>
            <dd className="m-0 text-ink">
              {event.assistents.map((assistent) => assistent.username).join(", ")}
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
    </div>
  );
}
