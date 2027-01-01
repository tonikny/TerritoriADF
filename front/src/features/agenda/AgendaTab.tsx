import { useState } from "react";
import { toast } from "react-toastify";
import { can } from "@territoriadf/contracts/permissions";
import type { AgendaEvent, AgendaEventCreate } from "@territoriadf/contracts/agenda";
import type { SessionUser } from "@territoriadf/contracts/users";

import { useAdf } from "@/contexts/AdfContext";
import { useAuth } from "@/contexts/AuthContext";
import { useLocalStorage } from "@/shared/hooks/useLocalStorage";
import { Glyph } from "@/shared/ui/Glyphs";
import {
  iconButtonClass,
  primaryButtonClass,
  roleSurfaceClass,
  roleToneFor,
  secondaryButtonClass,
  segmentedControlClass,
  segmentedItemActiveClass,
  segmentedItemClass,
} from "@/styles/uiStyles";
import {
  addDays,
  addMonths,
  agendaVisibilityOptions,
  formatMonth,
  formatWeek,
  monthGrid,
  monthRangeIso,
  todayKeyOf,
  upcomingRangeIso,
  weekGrid,
  weekRangeIso,
} from "@/utils/agenda/calendar";
import { storageKey } from "@/utils/storageKeys";
import { AgendaEventDetail } from "./AgendaEventDetail";
import { AgendaEventForm } from "./AgendaEventForm";
import { AgendaList } from "./AgendaList";
import { AgendaMonthGrid } from "./AgendaMonthGrid";
import { AgendaWeekGrid } from "./AgendaWeekGrid";
import { useAgenda, useAgendaMutations } from "./useAgenda";

type AgendaView = "mes" | "setmana" | "properes";

const VIEW_OPTIONS: { value: AgendaView; label: string }[] = [
  { value: "mes", label: "Mes" },
  { value: "setmana", label: "Setmana" },
  { value: "properes", label: "Properes" },
];

const DAY_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export function AgendaTab() {
  const { user } = useAuth();
  const { activeAdf } = useAdf();

  if (!user) {
    return null;
  }

  if (!activeAdf) {
    return <p className="text-sm text-muted">Tria una ADF per veure'n l'agenda.</p>;
  }

  // Cada ADF té la seva vista i el seu dia; en canviar d'ADF es remunta amb la clau nova.
  return <AgendaContent key={activeAdf.id} adfId={activeAdf.id} user={user} />;
}

function AgendaContent({ adfId, user }: { adfId: number; user: SessionUser }) {
  const { adfs, activeAdf } = useAdf();
  const isForeignAdf = user.role !== "admin" && user.adf_id !== adfId;
  const canManageAdf = can(user.permissions, "manage_agenda") && !isForeignAdf;
  const canManageFederation =
    can(user.permissions, "manage_federation_agenda") &&
    !isForeignAdf &&
    (activeAdf?.federation_id ?? null) !== null;
  const canCreate = canManageAdf || canManageFederation;
  const actionTone = roleToneFor(user.role);
  const actionSurface = actionTone
    ? `p-3 ${roleSurfaceClass(actionTone)}`
    : "p-3 rounded-lg border border-border bg-soft";
  const visibilitatOptions = agendaVisibilityOptions(canManageAdf, canManageFederation);
  const [storedView, setView] = useLocalStorage<AgendaView>(
    storageKey(`agenda_view:${adfId}`),
    "mes",
  );
  const [storedAnchorDay, setAnchorDay] = useLocalStorage<string>(
    storageKey(`agenda_day:${adfId}`),
    todayKeyOf(),
  );
  const view: AgendaView = VIEW_OPTIONS.some((option) => option.value === storedView)
    ? storedView
    : "mes";
  const anchorDay = DAY_KEY_PATTERN.test(storedAnchorDay) ? storedAnchorDay : todayKeyOf();
  const [selected, setSelected] = useState<AgendaEvent | null>(null);
  const [formEvent, setFormEvent] = useState<AgendaEvent | "new" | null>(null);

  const range =
    view === "mes"
      ? monthRangeIso(anchorDay)
      : view === "setmana"
        ? weekRangeIso(anchorDay)
        : upcomingRangeIso();
  const { events, loading, error } = useAgenda(adfId, range.from, range.to);
  const { create, update, remove, attendSelf } = useAgendaMutations();

  const isOwn = (event: AgendaEvent) => event.adf_id === adfId;
  const canEdit = (event: AgendaEvent) => {
    if (event.visibilitat === "FEDERACIO") {
      return (
        canManageFederation && (user.role === "admin" || user.federation_id === event.federation_id)
      );
    }
    return canManageAdf && (user.role === "admin" || isOwn(event));
  };

  const submitForm = async (input: AgendaEventCreate) => {
    if (formEvent === "new") {
      await create(input);
      toast.success("Esdeveniment creat.");
    } else if (formEvent) {
      const updated = await update(formEvent.id, input);
      setSelected(updated);
      toast.success("Esdeveniment actualitzat.");
    }
    setFormEvent(null);
  };

  const toggleAttendance = async (event: AgendaEvent, assistent: boolean) => {
    try {
      const updated = await attendSelf(event.id, assistent);
      setSelected((current) => (current?.id === updated.id ? updated : current));
    } catch {
      toast.error("No s'ha pogut canviar l'assistència.");
    }
  };

  const deleteSelected = async () => {
    if (!selected) {
      return;
    }
    try {
      await remove(selected.id);
      setSelected(null);
      toast.success("Esdeveniment esborrat.");
    } catch {
      toast.error("No s'ha pogut esborrar l'esdeveniment.");
    }
  };

  if (formEvent !== null) {
    const formVisibilitatOptions =
      formEvent !== "new" && formEvent.visibilitat === "FEDERACIO"
        ? agendaVisibilityOptions(
            canManageAdf && (user.role === "admin" || formEvent.adf_id === adfId),
            canManageFederation,
          )
        : visibilitatOptions;
    return (
      <div className="flex flex-col gap-3">
        <h4 className="m-0 text-sm font-semibold text-ink">
          {formEvent === "new" ? "Nou esdeveniment" : "Edita l'esdeveniment"}
        </h4>
        <div className={actionSurface}>
          <AgendaEventForm
            event={formEvent === "new" ? undefined : formEvent}
            visibilitatOptions={formVisibilitatOptions}
            onSubmit={submitForm}
            onCancel={() => setFormEvent(null)}
          />
        </div>
      </div>
    );
  }

  if (selected) {
    const owner = adfs.find((adf) => adf.id === selected.adf_id);
    return (
      <AgendaEventDetail
        event={selected}
        canEdit={canEdit(selected)}
        sharedBy={!isOwn(selected) && owner ? owner.nom : null}
        currentUserId={user.id}
        onBack={() => setSelected(null)}
        onEdit={() => setFormEvent(selected)}
        onDelete={deleteSelected}
        onToggleAttendance={(assistent) => toggleAttendance(selected, assistent)}
        tone={actionTone}
      />
    );
  }

  const today = todayKeyOf();

  return (
    <div className="flex flex-col gap-3">
      {canCreate && (
        <div className="flex justify-end">
          <span
            className={
              actionTone ? `inline-flex p-1 ${roleSurfaceClass(actionTone)}` : "inline-flex"
            }
          >
            <button
              type="button"
              onClick={() => setFormEvent("new")}
              className={primaryButtonClass}
            >
              <Glyph name="plus" size={16} />
              Nou esdeveniment
            </button>
          </span>
        </div>
      )}
      {isForeignAdf && (
        <p className="m-0 text-xs text-muted">
          Només veus les activitats compartides d'aquesta ADF.
        </p>
      )}

      <div className="flex flex-col items-center gap-2">
        <div className={segmentedControlClass} role="group" aria-label="Vista de l'agenda">
          {VIEW_OPTIONS.map((option) => (
            <button
              key={option.value}
              type="button"
              aria-pressed={view === option.value}
              onClick={() => setView(option.value)}
              className={`${segmentedItemClass} ${view === option.value ? segmentedItemActiveClass : ""}`}
            >
              {option.label}
            </button>
          ))}
        </div>

        {view === "properes" ? (
          <span className="text-sm font-semibold">Properes activitats</span>
        ) : (
          <div className="flex items-center justify-center gap-1">
            <button
              type="button"
              onClick={() =>
                setAnchorDay((day) => (view === "mes" ? addMonths(day, -1) : addDays(day, -7)))
              }
              aria-label={view === "mes" ? "Mes anterior" : "Setmana anterior"}
              title={view === "mes" ? "Mes anterior" : "Setmana anterior"}
              className={iconButtonClass}
            >
              <Glyph name="chevron" size={16} className="rotate-180" />
            </button>
            <span
              className={`text-center text-sm font-semibold first-letter:uppercase ${
                view === "mes" ? "min-w-28" : "min-w-40"
              }`}
            >
              {view === "mes" ? formatMonth(anchorDay) : formatWeek(anchorDay)}
            </span>
            <button
              type="button"
              onClick={() =>
                setAnchorDay((day) => (view === "mes" ? addMonths(day, 1) : addDays(day, 7)))
              }
              aria-label={view === "mes" ? "Mes següent" : "Setmana següent"}
              title={view === "mes" ? "Mes següent" : "Setmana següent"}
              className={iconButtonClass}
            >
              <Glyph name="chevron" size={16} />
            </button>
            <button
              type="button"
              onClick={() => setAnchorDay(today)}
              className={secondaryButtonClass}
            >
              Avui
            </button>
          </div>
        )}
      </div>

      {loading && <p className="text-sm text-muted">Carregant agenda…</p>}
      {error && (
        <p role="alert" className="text-sm text-alert">
          {error}
        </p>
      )}

      {!loading && !error && view === "mes" && (
        <AgendaMonthGrid
          days={monthGrid(anchorDay)}
          events={events}
          anchorKey={anchorDay}
          onSelect={setSelected}
        />
      )}
      {!loading && !error && view === "mes" && events.length === 0 && (
        <p className="text-sm text-muted">Cap activitat aquest mes.</p>
      )}
      {!loading && !error && view === "setmana" && (
        <AgendaWeekGrid days={weekGrid(anchorDay)} events={events} onSelect={setSelected} />
      )}
      {!loading && !error && view === "setmana" && events.length === 0 && (
        <p className="text-sm text-muted">Cap activitat aquesta setmana.</p>
      )}
      {!loading && !error && view === "properes" && (
        <AgendaList events={events} emptyText="Cap activitat propera." onSelect={setSelected} />
      )}
    </div>
  );
}
