import type { AgendaEvent } from "@territoriadf/contracts/agenda";

import { TIPUS_LABELS, formatEventWhen } from "@/utils/agenda/calendar";
import { TIPUS_ACCENT } from "./agendaStyles";
import { FederacioBadge } from "./FederacioBadge";

/** Llista cronològica d'activitats (vista «Properes» i resultat buit del mes). */
export function AgendaList({
  events,
  emptyText,
  onSelect,
}: {
  events: readonly AgendaEvent[];
  emptyText: string;
  onSelect: (event: AgendaEvent) => void;
}) {
  if (events.length === 0) {
    return <p className="text-sm text-muted">{emptyText}</p>;
  }
  return (
    <div className="flex flex-col gap-2">
      {events.map((event) => (
        <button
          key={event.id}
          type="button"
          onClick={() => onSelect(event)}
          className="flex items-start gap-2 w-full text-left border border-border rounded-lg p-2.5 bg-white hover:bg-soft cursor-pointer"
        >
          <span
            className={`mt-1 inline-block w-2 h-2 rounded-full shrink-0 ${TIPUS_ACCENT[event.tipus]}`}
            aria-hidden
          />
          <span className="flex-1 min-w-0">
            <span className="flex items-center gap-2 min-w-0">
              <span className="min-w-0 flex-1 text-sm font-semibold text-ink truncate">
                {event.titol}
              </span>
              {event.visibilitat === "FEDERACIO" && <FederacioBadge />}
            </span>
            <span className="block text-xs text-muted">
              {formatEventWhen(event)} · {TIPUS_LABELS[event.tipus]}
            </span>
          </span>
        </button>
      ))}
    </div>
  );
}
