import { useState } from "react";
import { toast } from "react-toastify";
import type { AgendaTask, AgendaTaskCreate } from "@territoriadf/contracts/agenda";

import { useUsers } from "@/features/users/useUsers";
import { Glyph } from "@/shared/ui/Glyphs";
import {
  compactSelectClass,
  iconButtonClass,
  primaryButtonClass,
  roleSurfaceClass,
  secondaryButtonClass,
  type RoleTone,
} from "@/styles/uiStyles";
import { formatDateKey, formatInstant } from "@/utils/agenda/calendar";
import { AgendaTaskForm } from "./AgendaTaskForm";
import { useAgendaTaskMutations, useAgendaTasks } from "./useAgendaTasks";

type TaskScope = "all" | "mine";

/**
 * Llista de tasques de l'ADF: qualsevol membre les marca fetes i s'hi pot
 * afegir o treure ell mateix; només gestió les crea, edita i assigna. El filtre
 * «Les meves tasques» mostra les assignades a la persona de la sessió. El to de
 * rol (blau per a coordinació, vermell per a administració) surt només a les
 * accions de gestió.
 */
export function AgendaTasks({
  adfId,
  canManage,
  canJoin,
  tone,
  currentUserId,
}: {
  adfId: number;
  canManage: boolean;
  /** Cert si la persona de la sessió és membre de l'ADF activa. */
  canJoin: boolean;
  /** To de les accions de gestió: blau per a coordinació, vermell per a administració. */
  tone?: RoleTone | undefined;
  currentUserId: string;
}) {
  const { tasks, loading, error } = useAgendaTasks(adfId);
  const { create, update, toggle, assignSelf, remove } = useAgendaTaskMutations();
  const usersQuery = useUsers(canManage);
  const [formTask, setFormTask] = useState<AgendaTask | "new" | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [scope, setScope] = useState<TaskScope>("all");

  const manageSurface = tone ? `p-1 ${roleSurfaceClass(tone)}` : "";
  const members = (usersQuery.data ?? [])
    .filter((item) => item.adf_id === adfId)
    .map((item) => ({ id: item.id, username: item.username }));
  const visibleTasks =
    scope === "mine"
      ? tasks.filter((task) => task.assignats.some((assignee) => assignee.id === currentUserId))
      : tasks;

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

  const toggleJoin = async (task: AgendaTask, join: boolean) => {
    try {
      await assignSelf(task.id, join);
    } catch {
      toast.error("No s'ha pogut canviar l'assignació.");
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
    <section className="flex flex-col gap-2" aria-label="Tasques">
      {canManage && formTask === null && (
        <div className="flex justify-end">
          <span className={tone ? `inline-flex p-1 ${roleSurfaceClass(tone)}` : "inline-flex"}>
            <button type="button" onClick={() => setFormTask("new")} className={primaryButtonClass}>
              <Glyph name="plus" size={16} />
              Nova tasca
            </button>
          </span>
        </div>
      )}

      {formTask !== null && (
        <div className={`flex flex-col gap-2 ${tone ? `p-3 ${roleSurfaceClass(tone)}` : ""}`}>
          <h5 className="m-0 text-sm font-semibold text-ink">
            {formTask === "new" ? "Nova tasca" : "Edita la tasca"}
          </h5>
          <AgendaTaskForm
            task={formTask === "new" ? undefined : formTask}
            members={members}
            onSubmit={submitForm}
            onCancel={() => setFormTask(null)}
          />
        </div>
      )}

      {formTask === null && (
        <>
          {!loading && !error && tasks.length > 0 && (
            <div className="flex items-center gap-2">
              <label className="flex items-center gap-2 text-xs text-muted">
                Filtre
                <select
                  value={scope}
                  onChange={(e) => setScope(e.target.value === "mine" ? "mine" : "all")}
                  aria-label="Filtre de tasques"
                  className={compactSelectClass}
                >
                  <option value="all">Totes les tasques</option>
                  <option value="mine">Les meves tasques</option>
                </select>
              </label>
            </div>
          )}
          {loading && <p className="text-sm text-muted">Carregant tasques…</p>}
          {error && (
            <p role="alert" className="text-sm text-alert">
              {error}
            </p>
          )}
          {!loading && !error && tasks.length === 0 && (
            <p className="text-sm text-muted">Cap tasca.</p>
          )}
          {!loading && !error && tasks.length > 0 && visibleTasks.length === 0 && (
            <p className="text-sm text-muted">No tens cap tasca assignada.</p>
          )}
          {!loading && !error && visibleTasks.length > 0 && (
            <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
              {visibleTasks.map((task) => {
                const joined = task.assignats.some((assignee) => assignee.id === currentUserId);
                return (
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
                      {task.assignats.length > 0 && (
                        <p className="m-0 text-xs text-muted">
                          Assignada a{" "}
                          {task.assignats.map((assignee) => assignee.username).join(", ")}
                        </p>
                      )}
                      {task.feta && task.feta_at && (
                        <p className="m-0 text-xs text-muted">
                          Feta el {formatInstant(task.feta_at)}
                        </p>
                      )}
                      {task.descripcio && (
                        <p className="m-0 text-sm text-ink whitespace-pre-wrap">
                          {task.descripcio}
                        </p>
                      )}
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      {canJoin && (
                        <button
                          type="button"
                          onClick={() => void toggleJoin(task, !joined)}
                          className={iconButtonClass}
                          aria-label={
                            joined ? `Em trec de «${task.titol}»` : `M'afegeixo a «${task.titol}»`
                          }
                          title={joined ? "Em trec" : "M'afegeixo"}
                        >
                          <Glyph name={joined ? "userMinus" : "userPlus"} size={16} />
                        </button>
                      )}
                      {canManage && confirmDelete !== task.id && (
                        <div className={`flex shrink-0 gap-1.5 ${manageSurface}`}>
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
                        <div className={`flex shrink-0 flex-col gap-1 ${manageSurface}`}>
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
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}
    </section>
  );
}
