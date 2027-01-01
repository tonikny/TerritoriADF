import { useRef, useState } from "react";
import type { AgendaTask, AgendaTaskCreate } from "@territoriadf/contracts/agenda";

import { FieldError } from "@/shared/ui/FieldError";
import { fieldErrorProps, useFocusFirstError, type FieldErrors } from "@/shared/ui/fieldErrors";
import { inputClass, primaryButtonClass, secondaryButtonClass } from "@/styles/uiStyles";
import { parseDateInput } from "@/utils/agenda/calendar";
import {
  agendaRowClass as rowLabelClass,
  agendaRowLabelClass as rowLabelTextClass,
} from "./AgendaDateTimePicker";

export function AgendaTaskForm({
  task,
  members,
  onSubmit,
  onCancel,
}: {
  task?: AgendaTask | undefined;
  /** Membres de l'ADF activa que es poden assignar a la tasca. */
  members: { id: string; username: string }[];
  onSubmit: (input: AgendaTaskCreate) => Promise<void>;
  onCancel: () => void;
}) {
  const [titol, setTitol] = useState(task?.titol ?? "");
  const [data, setData] = useState(task?.data ?? "");
  const [descripcio, setDescripcio] = useState(task?.descripcio ?? "");
  const [assignats, setAssignats] = useState<string[]>(
    task?.assignats.map((assignee) => assignee.id) ?? [],
  );
  const [errors, setErrors] = useState<FieldErrors>({});
  const [submitting, setSubmitting] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  useFocusFirstError(formRef, errors);

  const toggleMember = (id: string, checked: boolean) => {
    setAssignats((current) =>
      checked ? [...new Set([...current, id])] : current.filter((item) => item !== id),
    );
  };

  const handleSubmit = async () => {
    const nextErrors: FieldErrors = {};
    if (!titol.trim()) {
      nextErrors.titol = "Escriu un títol per a la tasca.";
    }
    if (data && !parseDateInput(data)) {
      nextErrors.data = "La data límit no és vàlida.";
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      return;
    }

    setSubmitting(true);
    try {
      await onSubmit({
        titol: titol.trim(),
        descripcio: descripcio.trim() || null,
        data: data || null,
        assignats,
      });
    } catch {
      setErrors({ form: "No s'ha pogut desar la tasca. Torna-ho a provar." });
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
      className="flex flex-col gap-2"
      data-agenda-task-form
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
        <span className={rowLabelTextClass}>Data límit</span>
        <input
          type="date"
          lang="ca-ES"
          value={data}
          onChange={(e) => {
            setData(e.target.value);
            setErrors({});
          }}
          className={`${inputClass} min-w-0 flex-1`}
          {...fieldErrorProps("data", errors)}
        />
      </label>
      <FieldError field="data" errors={errors} />

      <fieldset className="m-0 flex flex-col gap-1 border-0 p-0">
        <legend className="p-0 text-sm text-muted">Assignats</legend>
        {members.length === 0 && (
          <p className="m-0 text-xs text-muted">No hi ha membres per assignar.</p>
        )}
        {members.map((member) => (
          <label key={member.id} className="flex items-center gap-2 text-sm text-ink">
            <input
              type="checkbox"
              checked={assignats.includes(member.id)}
              onChange={(e) => toggleMember(member.id, e.target.checked)}
              className="h-4 w-4 cursor-pointer accent-primary"
            />
            {member.username}
          </label>
        ))}
      </fieldset>

      <label className="flex flex-col gap-1 text-sm text-muted">
        Descripció
        <textarea
          value={descripcio}
          onChange={(e) => setDescripcio(e.target.value)}
          className={`${inputClass} h-20 resize-y`}
        />
      </label>

      {errors.form && (
        <p role="alert" className="m-0 text-sm text-alert">
          {errors.form}
        </p>
      )}

      <div className="flex gap-2">
        <button
          type="submit"
          disabled={submitting}
          className={`${primaryButtonClass} flex-1 disabled:opacity-70`}
        >
          {submitting ? "Desant…" : task ? "Desa els canvis" : "Crea la tasca"}
        </button>
        <button type="button" onClick={onCancel} className={`${secondaryButtonClass} flex-1`}>
          Cancel·la
        </button>
      </div>
    </form>
  );
}
