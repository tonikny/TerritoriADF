import type { AgendaEvent } from "@territoriadf/contracts/agenda";

import {
  WEEKDAY_LABELS,
  eventsOnDay,
  formatEventWhen,
  parseDayKey,
  todayKeyOf,
} from "@/utils/agenda/calendar";
import { TIPUS_ACCENT } from "./agendaStyles";
import { FederacioBadge } from "./FederacioBadge";

export function AgendaWeekGrid({
  days,
  events,
  onSelect,
}: {
  days: string[];
  events: readonly AgendaEvent[];
  onSelect: (event: AgendaEvent) => void;
}) {
  const todayKey = todayKeyOf();

  return (
    <div role="grid" aria-label="Calendari de la setmana" className="flex flex-col gap-2">
      {days.map((dayKey, index) => {
        const dayEvents = eventsOnDay(events, dayKey);
        const { day } = parseDayKey(dayKey);
        const isToday = dayKey === todayKey;
        return (
          <div
            key={dayKey}
            role="gridcell"
            aria-label={dayKey}
            className={`flex gap-3 rounded-lg border p-2.5 ${
              isToday ? "border-primary bg-white" : "border-border bg-white"
            }`}
          >
            <div
              className={`shrink-0 flex items-baseline gap-1 whitespace-nowrap ${
                isToday ? "text-primary" : "text-ink"
              }`}
            >
              {/* weekGrid comença sempre en dilluns: l'índex és el dia de la setmana. */}
              <span className="uppercase text-xs font-semibold text-muted">
                {WEEKDAY_LABELS[index]}
              </span>
              <span className="text-base font-semibold leading-tight">{day}</span>
            </div>
            {dayEvents.length > 0 && (
              <div className="flex-1 min-w-0 flex flex-col gap-1.5">
                {dayEvents.map((event) => (
                  <button
                    key={event.id}
                    type="button"
                    onClick={() => onSelect(event)}
                    className="flex items-start gap-2 w-full text-left border-0 bg-soft hover:bg-border/40 rounded-md px-2 py-1.5 cursor-pointer min-w-0"
                  >
                    <span
                      className={`mt-1.5 inline-block w-2 h-2 rounded-full shrink-0 ${TIPUS_ACCENT[event.tipus]}`}
                      aria-hidden
                    />
                    <span className="flex-1 min-w-0">
                      <span className="flex items-center gap-2 min-w-0">
                        <span className="min-w-0 flex-1 text-sm font-semibold text-ink truncate">
                          {event.titol}
                        </span>
                        {event.visibilitat === "FEDERACIO" && <FederacioBadge />}
                      </span>
                      <span className="block text-xs text-muted">{formatEventWhen(event)}</span>
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
