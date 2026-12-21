import { useRef, useState } from "react";
import type {
  AgendaEvent,
  AgendaEventCreate,
  AgendaTipus,
  AgendaVisibilitat,
} from "@territoriadf/contracts/agenda";

import { FieldError } from "@/shared/ui/FieldError";
import { fieldErrorProps, useFocusFirstError, type FieldErrors } from "@/shared/ui/fieldErrors";
import { Glyph } from "@/shared/ui/Glyphs";
import {
  inputClass,
  primaryButtonClass,
  secondaryButtonClass,
  selectClass,
} from "@/styles/uiStyles";
import {
  RECORDATORI_OPTIONS,
  TIPUS_OPTIONS,
  allDayRangeIso,
  formatRecordatori,
  localDateTimeToIso,
  parseDateInput,
  toDateInput,
  toDateTimeInput,
} from "@/utils/agenda/calendar";
import {
  AgendaDateTimePicker,
  agendaRowClass as rowLabelClass,
  agendaRowLabelClass as rowLabelTextClass,
} from "./AgendaDateTimePicker";

const pad2 = (value: number) => String(value).padStart(2, "0");

/** Valor de fi per defecte quan només s'ha omplert l'inici: mateix dia i dues hores després. */
function defaultEndFromStart(start: string): string {
  if (start.length === 10) {
    return start;
  }
  const [datePart = "", timePart = ""] = start.split("T");
  const [year = 1970, month = 1, day = 1] = datePart.split("-").map(Number);
  const [hour = 0, minute = 0] = timePart.split(":").map(Number);
  const end = new Date(Date.UTC(year, month - 1, day, hour + 2, minute));
  return `${end.getUTCFullYear()}-${pad2(end.getUTCMonth() + 1)}-${pad2(end.getUTCDate())}T${pad2(end.getUTCHours())}:${pad2(end.getUTCMinutes())}`;
}

export function AgendaEventForm({
  event,
  visibilitatOptions,
  onSubmit,
  onCancel,
}: {
  event?: AgendaEvent | undefined;
  visibilitatOptions: readonly { value: AgendaVisibilitat; label: string }[];
  onSubmit: (input: AgendaEventCreate) => Promise<void>;
  onCancel: () => void;
}) {
  const [titol, setTitol] = useState(event?.titol ?? "");
  const [tipus, setTipus] = useState<AgendaTipus>(event?.tipus ?? "guardia");
  const [totElDia, setTotElDia] = useState(event?.tot_el_dia ?? false);
  const [inici, setInici] = useState(
    event ? (event.tot_el_dia ? toDateInput(event.inici) : toDateTimeInput(event.inici)) : "",
  );
  const [fi, setFi] = useState(
    event ? (event.tot_el_dia ? toDateInput(event.fi) : toDateTimeInput(event.fi)) : "",
  );
  const [lloc, setLloc] = useState(event?.lloc ?? "");
  const [descripcio, setDescripcio] = useState(event?.descripcio ?? "");
  const defaultVisibilitat = event?.visibilitat ?? visibilitatOptions[0]?.value ?? "ADF_PRIVADA";
  const [visibilitat, setVisibilitat] = useState<AgendaVisibilitat>(
    visibilitatOptions.some((option) => option.value === defaultVisibilitat)
      ? defaultVisibilitat
      : (visibilitatOptions[0]?.value ?? "ADF_PRIVADA"),
  );
  const [recordatori, setRecordatori] = useState(String(event?.recordatori_minuts ?? ""));
  // Un valor antic o creat per l'API (p. ex. 45 min) tamb\u00e9 s'ha de veure triat.
  const recordatoriOptions = RECORDATORI_OPTIONS.some(
    (option) => (option.value === null ? "" : String(option.value)) === recordatori,
  )
    ? RECORDATORI_OPTIONS
    : [
        ...RECORDATORI_OPTIONS,
        { value: Number(recordatori), label: formatRecordatori(Number(recordatori)) },
      ];
  const [errors, setErrors] = useState<FieldErrors>({});
  const [submitting, setSubmitting] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  useFocusFirstError(formRef, errors);

  const toggleAllDay = (checked: boolean) => {
    setTotElDia(checked);
    if (checked) {
      setInici((value) => value.slice(0, 10));
      setFi((value) => value.slice(0, 10));
    } else {
      setInici((value) => (value.length === 10 ? `${value}T09:00` : value));
      setFi((value) => (value.length === 10 ? `${value}T11:00` : value));
    }
  };

  const validateSchedule = () => {
    const nextErrors: FieldErrors = {};
    let iniciIso: string | null = null;
    let fiIso: string | null = null;
    if (totElDia) {
      const startKey = parseDateInput(inici);
      const endKey = parseDateInput(fi);
      if (!startKey) {
        nextErrors.inici = "Tria la data d'inici.";
      }
      if (!endKey) {
        nextErrors.fi = "Tria la data de fi.";
      }
      if (startKey && endKey) {
        if (endKey < startKey) {
          nextErrors.fi = "La data de fi ha de ser igual o posterior a la d'inici.";
        } else {
          const range = allDayRangeIso(startKey, endKey);
          iniciIso = range.from;
          fiIso = range.to;
        }
      }
    } else {
      iniciIso = localDateTimeToIso(inici);
      fiIso = localDateTimeToIso(fi);
      if (!iniciIso) {
        nextErrors.inici = "Tria la data i l'hora d'inici.";
      }
      if (!fiIso) {
        nextErrors.fi = "Tria la data i l'hora de fi.";
      }
      if (iniciIso && fiIso && Date.parse(fiIso) < Date.parse(iniciIso)) {
        nextErrors.fi = "La data de fi ha de ser igual o posterior a la d'inici.";
      }
    }
    return { nextErrors, iniciIso, fiIso };
  };

  const handleSubmit = async () => {
    const nextErrors: FieldErrors = {};
    if (!titol.trim()) {
      nextErrors.titol = "Escriu un títol per a l'esdeveniment.";
    }
    const schedule = validateSchedule();
    Object.assign(nextErrors, schedule.nextErrors);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0 || !schedule.iniciIso || !schedule.fiIso) {
      return;
    }

    setSubmitting(true);
    try {
      await onSubmit({
        titol: titol.trim(),
        tipus,
        inici: schedule.iniciIso,
        fi: schedule.fiIso,
        tot_el_dia: totElDia,
        lloc: lloc.trim() || null,
        descripcio: descripcio.trim() || null,
        visibilitat,
        recordatori_minuts: recordatori === "" ? null : Number(recordatori),
      });
    } catch {
      setErrors({ form: "No s'ha pogut desar l'esdeveniment. Torna-ho a provar." });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form
      ref={formRef}
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        void handleSubmit();
      }}
      className="flex flex-1 flex-col gap-2"
      data-agenda-form
    >
      <label className={rowLabelClass}>
        <span className={rowLabelTextClass}>Títol</span>
        <input
          type="text"
          value={titol}
          onChange={(e) => {
            setTitol(e.target.value);
            setErrors({});
          }}
          className={`${inputClass} min-w-0 flex-1`}
          {...fieldErrorProps("titol", errors)}
        />
      </label>
      <FieldError field="titol" errors={errors} />

      <label className={rowLabelClass}>
        <span className={rowLabelTextClass}>Tipus</span>
        <select
          value={tipus}
          onChange={(e) => setTipus(e.target.value as AgendaTipus)}
          className={`${selectClass} min-w-0 flex-1`}
        >
          {TIPUS_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </label>

      <label className="inline-flex w-fit items-center gap-2 self-start text-sm text-ink">
        <input
          type="checkbox"
          checked={totElDia}
          onChange={(e) => toggleAllDay(e.target.checked)}
        />
        Tot el dia
      </label>

      <AgendaDateTimePicker
        label="Inici"
        value={inici}
        allDay={totElDia}
        defaultTime="09:00"
        onChange={(next) => {
          setInici(next);
          if (next) {
            setFi((current) => (current ? current : defaultEndFromStart(next)));
          }
          setErrors({});
        }}
        errorProps={fieldErrorProps("inici", errors)}
      />
      <FieldError field="inici" errors={errors} />
      <AgendaDateTimePicker
        label="Fi"
        value={fi}
        allDay={totElDia}
        defaultTime="11:00"
        onChange={(next) => {
          setFi(next);
          setErrors({});
        }}
        errorProps={fieldErrorProps("fi", errors)}
      />
      <FieldError field="fi" errors={errors} />

      <label className={rowLabelClass}>
        <span className={rowLabelTextClass}>Lloc</span>
        <input
          type="text"
          value={lloc}
          onChange={(e) => setLloc(e.target.value)}
          className={`${inputClass} min-w-0 flex-1`}
        />
      </label>

      <label className="flex flex-col gap-1 text-sm text-muted">
        Descripció
        <textarea
          value={descripcio}
          onChange={(e) => setDescripcio(e.target.value)}
          className={`${inputClass} h-20 resize-y`}
        />
      </label>

      <label className={rowLabelClass}>
        <span className={rowLabelTextClass}>Visibilitat</span>
        <select
          value={visibilitat}
          onChange={(e) => setVisibilitat(e.target.value as AgendaVisibilitat)}
          className={`${selectClass} min-w-0 flex-1`}
        >
          {visibilitatOptions.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </label>

      <label className={rowLabelClass}>
        <span className={rowLabelTextClass}>Recordatori</span>
        <select
          value={recordatori}
          onChange={(e) => setRecordatori(e.target.value)}
          className={`${selectClass} min-w-0 flex-1`}
        >
          {recordatoriOptions.map((option) => (
            <option key={option.label} value={option.value === null ? "" : String(option.value)}>
              {option.label}
            </option>
          ))}
        </select>
      </label>

      {errors.form && (
        <p role="alert" className="m-0 text-sm text-alert">
          {errors.form}
        </p>
      )}

      <div className="sticky bottom-0 z-10 mt-auto flex gap-2 bg-white py-2">
        <button
          type="submit"
          disabled={submitting}
          className={`${primaryButtonClass} flex-1 disabled:opacity-70`}
        >
          <Glyph name="plus" size={16} />
          {submitting ? "Desant…" : event ? "Desa els canvis" : "Crea l'esdeveniment"}
        </button>
        <button type="button" onClick={onCancel} className={`${secondaryButtonClass} flex-1`}>
          Cancel·la
        </button>
      </div>
    </form>
  );
}
