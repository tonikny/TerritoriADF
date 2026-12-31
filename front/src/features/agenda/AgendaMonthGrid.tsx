import type { AgendaEvent } from "@territoriadf/contracts/agenda";

import { WEEKDAY_LABELS, eventsOnDay, parseDayKey, todayKeyOf } from "@/utils/agenda/calendar";
import { TIPUS_ACCENT } from "./agendaStyles";

const MAX_PER_DAY = 3;

export function AgendaMonthGrid({
  days,
  events,
  anchorKey,
  onSelect,
}: {
  days: string[];
  events: readonly AgendaEvent[];
  anchorKey: string;
  onSelect: (event: AgendaEvent) => void;
}) {
  const todayKey = todayKeyOf();
  const anchorMonth = parseDayKey(anchorKey).month;

  return (
    <div role="grid" aria-label="Calendari del mes" className="flex flex-col gap-1">
      <div role="row" className="grid grid-cols-7 gap-1">
        {WEEKDAY_LABELS.map((label) => (
          <div
            key={label}
            role="columnheader"
            className="text-center text-xs font-semibold text-muted py-1"
          >
            {label}
          </div>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-1">
        {days.map((dayKey) => {
          const dayEvents = eventsOnDay(events, dayKey);
          const { day, month } = parseDayKey(dayKey);
          const inMonth = month === anchorMonth;
          const isToday = dayKey === todayKey;
          return (
            <div
              key={dayKey}
              role="gridcell"
              aria-label={dayKey}
              className={`min-h-20 rounded-md border p-1 flex flex-col gap-0.5 ${
                inMonth ? "border-border bg-white" : "border-border/60 bg-soft/50"
              }`}
            >
              <div
                className={`text-xs font-semibold leading-none mb-0.5 ${
                  isToday
                    ? "bg-primary text-white rounded-full w-5 h-5 flex items-center justify-center"
                    : inMonth
                      ? "text-ink"
                      : "text-faint"
                }`}
              >
                {day}
              </div>
              {dayEvents.slice(0, MAX_PER_DAY).map((event) => (
                <button
                  key={event.id}
                  type="button"
                  onClick={() => onSelect(event)}
                  title={
                    event.visibilitat === "FEDERACIO" ? `${event.titol} · Federació` : event.titol
                  }
                  className={`flex items-center gap-1 w-full text-left border-0 bg-soft hover:bg-border/40 rounded px-1 py-0.5 cursor-pointer text-xs leading-tight min-w-0 ${
                    event.visibilitat === "FEDERACIO" ? "ring-1 ring-inset ring-primary/40" : ""
                  }`}
                >
                  <span
                    className={`inline-block w-1.5 h-1.5 rounded-full shrink-0 ${TIPUS_ACCENT[event.tipus]}`}
                    aria-hidden
                  />
                  <span className="truncate">{event.titol}</span>
                  {event.visibilitat === "FEDERACIO" && <span className="sr-only">Federació</span>}
                </button>
              ))}
              {dayEvents.length > MAX_PER_DAY && (
                <span className="text-xs text-muted px-1">
                  +{dayEvents.length - MAX_PER_DAY} més
                </span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
