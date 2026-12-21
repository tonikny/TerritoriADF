import { useState } from "react";
import { toast } from "react-toastify";
import type { AgendaTask, AgendaTaskCreate } from "@territoriadf/contracts/agenda";

import { Glyph } from "@/shared/ui/Glyphs";
import { iconButtonClass, secondaryButtonClass } from "@/styles/uiStyles";
import { formatDateKey } from "@/utils/agenda/calendar";
import { AgendaTaskForm } from "./AgendaTaskForm";
import { useAgendaTaskMutations, useAgendaTasks } from "./useAgendaTasks";

/** Llista de tasques de l'ADF: qualsevol membre les marca fetes; només gestió les crea i edita. */
export function AgendaTasks({ adfId, canManage }: { adfId: number; canManage: boolean }) {
  const { tasks, loading, error } = useAgendaTasks(adfId);
  const { create, update, toggle, remove } = useAgendaTaskMutations();
  const [formTask, setFormTask] = useState<AgendaTask | "new" | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);

  const submitForm = async (input: AgendaTaskCreate) => {
    if (formTask === "new") {
      await create(input);
      toast.success("Tasca creada.");
    } else if (formTask) {
      await update(formTask.id, input);
      toast.success("Tasca actualitzada.");
    }
    setFormTask(null);
  };

  const toggleDone = async (task: AgendaTask) => {
    try {
      await toggle(task.id, !task.feta);
    } catch {
      toast.error("No s'ha pogut canviar l'estat de la tasca.");
    }
  };

  const deleteTask = async (task: AgendaTask) => {
    try {
      await remove(task.id);
      setConfirmDelete(null);
      toast.success("Tasca esborrada.");
    } catch {
      toast.error("No s'ha pogut esborrar la tasca.");
    }
  };

  return (
    <section className="flex flex-col gap-2 border-t border-border pt-3" aria-label="Tasques">
      <div className="flex items-center justify-between gap-2">
        <h4 className="m-0 text-sm font-semibold text-ink">Tasques</h4>
        {canManage && formTask === null && (
          <button type="button" onClick={() => setFormTask("new")} className={secondaryButtonClass}>
            <Glyph name="plus" size={16} />
            Nova tasca
          </button>
        )}
      </div>

      {formTask !== null && (
        <div className="flex flex-col gap-2">
          <h5 className="m-0 text-sm font-semibold text-ink">
            {formTask === "new" ? "Nova tasca" : "Edita la tasca"}
          </h5>
          <AgendaTaskForm
            task={formTask === "new" ? undefined : formTask}
            onSubmit={submitForm}
            onCancel={() => setFormTask(null)}
          />
        </div>
      )}

      {formTask === null && (
        <>
          {loading && <p className="text-sm text-muted">Carregant tasques…</p>}
          {error && (
            <p role="alert" className="text-sm text-alert">
              {error}
            </p>
          )}
          {!loading && !error && tasks.length === 0 && (
            <p className="text-sm text-muted">Cap tasca.</p>
          )}
          {!loading && !error && tasks.length > 0 && (
            <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
              {tasks.map((task) => (
                <li
                  key={task.id}
                  className="flex items-start gap-2 rounded-lg border border-border bg-white p-2"
                >
                  <input
                    type="checkbox"
                    checked={task.feta}
                    onChange={() => void toggleDone(task)}
                    aria-label={
                      task.feta
                        ? `Marca «${task.titol}» com a pendent`
                        : `Marca «${task.titol}» com a feta`
                    }
                    className="mt-1 h-4 w-4 shrink-0 cursor-pointer accent-primary"
                  />
                  <div className="min-w-0 flex-1">
                    <p
                      className={`m-0 text-sm font-semibold ${
                        task.feta ? "text-muted line-through" : "text-ink"
                      }`}
                    >
                      {task.titol}
                    </p>
                    {task.data && (
                      <p className="m-0 text-xs text-muted">
                        Data límit: {formatDateKey(task.data)}
                      </p>
                    )}
                    {task.descripcio && (
                      <p className="m-0 text-sm text-ink whitespace-pre-wrap">{task.descripcio}</p>
                    )}
                  </div>
                  {canManage && confirmDelete !== task.id && (
                    <div className="flex shrink-0 gap-1">
                      <button
                        type="button"
                        onClick={() => setFormTask(task)}
                        className={iconButtonClass}
                        aria-label={`Edita «${task.titol}»`}
                        title={`Edita «${task.titol}»`}
                      >
                        <Glyph name="edit" size={16} />
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(task.id)}
                        className={iconButtonClass}
                        aria-label={`Esborra «${task.titol}»`}
                        title={`Esborra «${task.titol}»`}
                      >
                        <Glyph name="trash" size={16} />
                      </button>
                    </div>
                  )}
                  {canManage && confirmDelete === task.id && (
                    <div className="flex shrink-0 flex-col gap-1">
                      <button
                        type="button"
                        onClick={() => void deleteTask(task)}
                        className={secondaryButtonClass}
                      >
                        Sí, esborra
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(null)}
                        className={secondaryButtonClass}
                      >
                        Cancel·la
                      </button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}
