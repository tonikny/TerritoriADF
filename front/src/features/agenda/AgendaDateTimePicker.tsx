import { useState, type InputHTMLAttributes } from "react";

import { Glyph } from "@/shared/ui/Glyphs";
import { parseDateInput } from "@/utils/agenda/calendar";

/** Fila d'etiqueta + camp, compartida amb `AgendaEventForm` per alinear-ho tot. */
export const agendaRowClass = "flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted";
export const agendaRowLabelClass = "w-20 sm:w-24 shrink-0 text-right";

const fieldClass =
  "relative flex min-h-8 min-w-0 items-stretch overflow-hidden rounded-md border border-border-strong bg-white [@media(pointer:coarse)]:min-h-11";

/** `YYYY-MM-DD` → `dd/mm/aaaa` per mostrar-lo al camp de data. */
function formatDateDisplay(key: string): string {
  if (!parseDateInput(key)) {
    return "";
  }
  const [year, month, day] = key.split("-");
  return `${day}/${month}/${year}`;
}

/** Camp visible amb un input nadiu transparent a sobre de tot el control. */
function PickerField({
  display,
  glyph,
  native,
  className = "",
}: {
  display: string;
  glyph: "calendar" | "clock";
  native: InputHTMLAttributes<HTMLInputElement>;
  className?: string;
}) {
  return (
    <div className={`${fieldClass} ${className}`}>
      <div
        className={`flex min-w-0 flex-1 items-center px-1.5 py-1 text-base ${
          display ? "text-ink" : "text-faint"
        }`}
      >
        <span className="whitespace-nowrap">{display}</span>
      </div>
      <span className="inline-flex w-8 shrink-0 items-center justify-center border-l border-border-strong bg-white text-ink">
        <Glyph name={glyph} size={18} />
      </span>
      <input
        {...native}
        className="absolute inset-0 h-full min-h-0! w-full cursor-pointer opacity-0"
      />
    </div>
  );
}

/**
 * Camp de data i hora del formulari:
 * - Tots dos controls són sencers un camp nadiu transparent a sobre.
 * - La data obre el calendari nadiu i l'hora el selector nadiu (on també
 *   s'escriuen els números).
 * - En pantalles molt estretes els camps baixen a una segona línia perquè la
 *   data sencera no es talli.
 */
export function AgendaDateTimePicker({
  label,
  value,
  allDay,
  defaultTime,
  onChange,
  errorProps = {},
}: {
  label: string;
  value: string;
  allDay: boolean;
  defaultTime: string;
  onChange: (value: string) => void;
  errorProps?: { "aria-invalid"?: true; "aria-describedby"?: string };
}) {
  const date = parseDateInput(value.slice(0, 10)) ?? "";
  const storedTime = value.slice(11, 16);
  const [pendingTime, setPendingTime] = useState(defaultTime);
  const time = /^\d{2}:\d{2}$/.test(storedTime) ? storedTime : pendingTime;
  const dateDisplay = formatDateDisplay(date);

  const changeDate = (nextDate: string) => {
    onChange(allDay ? nextDate : `${nextDate}T${time}`);
  };

  const changeTime = (nextTime: string) => {
    if (!/^\d{2}:\d{2}$/.test(nextTime)) {
      return;
    }
    setPendingTime(nextTime);
    if (date) {
      onChange(`${date}T${nextTime}`);
    }
  };

  return (
    <div className={agendaRowClass}>
      <span className={agendaRowLabelClass}>{label}</span>
      {/* 15rem = data mínima sense retallar (8.5rem) + separació + hora (6rem). */}
      <div className="flex min-w-[15rem] flex-1 items-stretch gap-2">
        <PickerField
          className="flex-1"
          display={dateDisplay || "dd/mm/aaaa"}
          glyph="calendar"
          native={{
            type: "date",
            lang: "ca-ES",
            "aria-label": `${label}: obrir calendari`,
            value: date,
            onChange: (event) => {
              const key = parseDateInput(event.target.value);
              if (key) {
                changeDate(key);
              }
            },
            ...errorProps,
          }}
        />
        {!allDay && (
          <PickerField
            className="w-24 shrink-0"
            display={time}
            glyph="clock"
            native={{
              type: "time",
              lang: "ca-ES",
              "aria-label": `${label}: hora`,
              value: time,
              onChange: (event) => changeTime(event.target.value),
              ...errorProps,
            }}
          />
        )}
      </div>
    </div>
  );
}
