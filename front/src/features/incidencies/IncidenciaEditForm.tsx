import { useRef, useState } from "react";
import type { Incidencia } from "@territoriadf/contracts/incidencies";
import type { LatLon } from "@/map/core/types";
import { useIncidencies } from "./useIncidencies";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "react-toastify";
import {
  inputClass,
  primaryButtonClass,
  roleSurfaceClass,
  secondaryButtonClass,
  selectClass,
} from "@/styles/uiStyles";
import { fieldErrorProps, useFocusFirstError, type FieldErrors } from "@/shared/ui/fieldErrors";
import { FieldError } from "@/shared/ui/FieldError";
import {
  displayCategoria,
  ESTATS_INCIDENCIA,
  PRECISIONS_INCIDENCIA,
  PRIORITATS_INCIDENCIA,
  TIPUS_INCIDENCIA,
  VISIBILITATS_INCIDENCIA,
} from "@/utils/incidenciaConstants";

export function IncidenciaEditForm({
  incidencia,
  draftPosition = null,
  onCancel,
  onDone,
}: {
  incidencia: Incidencia;
  /** Posició arrossegada al mapa (sense límit). `null` = no s'ha mogut. */
  draftPosition?: LatLon | null;
  onCancel: () => void;
  onDone: () => void;
}) {
  const { addEvent } = useIncidencies();
  const { user } = useAuth();
  // Rol efectiu (respecta "veure com" de l'admin): només coordinador de la mateixa ADF o admin real.
  const canChangeVisibility =
    user?.role === "admin" ||
    (user?.role === "coordinador" && user.adf_id !== null && user.adf_id === incidencia.adf_id);
  const [newTitol, setNewTitol] = useState(incidencia.titol);
  const [newTipus, setNewTipus] = useState<string>(incidencia.tipus);
  const [newStatus, setNewStatus] = useState<string>(incidencia.estat);
  const [newPriority, setNewPriority] = useState<string>(incidencia.prioritat);
  const [newPrecisio, setNewPrecisio] = useState<string>(incidencia.precisio);
  const [newVisibilitat, setNewVisibilitat] = useState<string>(incidencia.visibilitat);
  const [newComment, setNewComment] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const formRef = useRef<HTMLFormElement>(null);
  useFocusFirstError(formRef, errors);

  const positionChanged =
    draftPosition !== null &&
    (draftPosition.lat !== incidencia.lat || draftPosition.lon !== incidencia.lon);
  const titleChanged = newTitol.trim() !== incidencia.titol;

  const hasChanges =
    titleChanged ||
    positionChanged ||
    newTipus !== incidencia.tipus ||
    newStatus !== incidencia.estat ||
    newPriority !== incidencia.prioritat ||
    newPrecisio !== incidencia.precisio ||
    (canChangeVisibility && newVisibilitat !== incidencia.visibilitat) ||
    !!newComment;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!newTitol.trim()) {
      setErrors({ titol: "Escriu un títol per a la incidència." });
      return;
    }
    setErrors({});
    if (!hasChanges) {
      return;
    }

    setIsSubmitting(true);
    try {
      if (titleChanged) {
        await addEvent(incidencia.id, "CANVI_TITOL", {
          anterior: incidencia.titol,
          nou: newTitol.trim(),
        });
      }
      if (newTipus !== incidencia.tipus) {
        await addEvent(incidencia.id, "CANVI_TIPUS", {
          anterior: incidencia.tipus,
          nou: newTipus,
        });
      }
      if (newStatus !== incidencia.estat) {
        await addEvent(incidencia.id, "CANVI_ESTAT", {
          anterior: incidencia.estat,
          nou: newStatus,
        });
      }
      if (newPriority !== incidencia.prioritat) {
        await addEvent(incidencia.id, "CANVI_PRIORITAT", {
          anterior: incidencia.prioritat,
          nou: newPriority,
        });
      }
      // Si s'ha mogut, l'esdeveniment d'ubicació ja hi porta la precisió nova.
      if (newPrecisio !== incidencia.precisio && !positionChanged) {
        await addEvent(incidencia.id, "CANVI_PRECISIO", {
          anterior: incidencia.precisio,
          nou: newPrecisio,
        });
      }
      if (positionChanged && draftPosition) {
        await addEvent(incidencia.id, "CANVI_UBICACIO", {
          nova: { lat: draftPosition.lat, lon: draftPosition.lon, precisio: newPrecisio },
        });
      }
      if (canChangeVisibility && newVisibilitat !== incidencia.visibilitat) {
        await addEvent(incidencia.id, "CANVI_VISIBILITAT", {
          anterior: incidencia.visibilitat,
          nou: newVisibilitat,
        });
      }
      if (newComment) {
        await addEvent(incidencia.id, "OBSERVACIO", {
          comentari: newComment,
        });
      }
      toast.success("Incidència actualitzada");
      onDone();
    } catch {
      toast.error("Error al actualitzar la incidència");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    // Els clics del formulari no han d'arribar al mapa ni al panell, que els
    // fan servir per deseleccionar. El formulari no muta res en clicar: per
    // això no hi ha cap tecla equivalent.
    // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions, jsx-a11y/click-events-have-key-events -- el clic no fa cap acció, només atura la propagació
    <form
      ref={formRef}
      noValidate
      onSubmit={(e) => {
        void handleSubmit(e);
      }}
      onClick={(e) => e.stopPropagation()}
    >
      <div className="flex flex-col gap-3">
        <div className="text-sm flex flex-col gap-1 rounded-lg text-center text-ink bg-accent px-2 py-1">
          Pots arrossegar el marcador per corregir la ubicació de la incidència
        </div>

        <label className="text-sm text-muted flex flex-col gap-1">
          Títol:
          <input
            id="incidencia-edit-titol"
            type="text"
            value={newTitol}
            onChange={(e) => {
              setNewTitol(e.target.value);
              setErrors({});
            }}
            className={inputClass}
            required
            {...fieldErrorProps("titol", errors)}
          />
        </label>
        <FieldError field="titol" errors={errors} />

        <label className="text-sm text-muted flex flex-col gap-1">
          Tipus d'incidència:
          <select
            value={newTipus}
            onChange={(e) => setNewTipus(e.target.value)}
            className={selectClass}
          >
            {TIPUS_INCIDENCIA.map((t) => (
              <option key={t.value} value={t.value}>
                {t.icon ? `${t.icon} ${t.label}` : t.label}
              </option>
            ))}
          </select>
        </label>

        <div className="flex gap-2">
          <label className="flex-1 text-sm text-muted flex flex-col gap-1">
            Estat:
            <select
              value={newStatus}
              onChange={(e) => setNewStatus(e.target.value)}
              className={selectClass}
            >
              {ESTATS_INCIDENCIA.map((estat) => (
                <option key={estat.value} value={estat.value}>
                  {estat.label}
                </option>
              ))}
            </select>
          </label>
          <label className="flex-1 text-sm text-muted flex flex-col gap-1">
            Prioritat:
            <select
              value={newPriority}
              onChange={(e) => setNewPriority(e.target.value)}
              className={selectClass}
            >
              {PRIORITATS_INCIDENCIA.map((prioritat) => (
                <option key={prioritat.value} value={prioritat.value}>
                  {prioritat.icon ? `${prioritat.icon} ${prioritat.label}` : prioritat.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        <label className="text-sm text-muted flex flex-col gap-1">
          Precissió de l'ubicació:
          <select
            value={newPrecisio}
            onChange={(e) => setNewPrecisio(e.target.value)}
            className={selectClass}
          >
            {PRECISIONS_INCIDENCIA.map((precisio) => (
              <option key={precisio.value} value={precisio.value}>
                {precisio.icon ? `${precisio.icon} ${precisio.label}` : precisio.label}
              </option>
            ))}
          </select>
        </label>

        {canChangeVisibility ? (
          <label
            className={`text-sm text-muted flex flex-col gap-1 p-2 ${roleSurfaceClass("coord")}`}
          >
            Visibilitat:
            <select
              value={newVisibilitat}
              onChange={(e) => setNewVisibilitat(e.target.value)}
              className={selectClass}
            >
              {VISIBILITATS_INCIDENCIA.map((visibilitat) => (
                <option key={visibilitat.value} value={visibilitat.value}>
                  {visibilitat.icon
                    ? `${visibilitat.icon} ${visibilitat.label}`
                    : visibilitat.label}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <label
            className="text-sm text-muted flex flex-col gap-1"
            title="Només el coordinador de la teva ADF pot canviar la visibilitat"
          >
            Visibilitat (només lectura — la pot canviar el coordinador):
            <input
              value={displayCategoria(VISIBILITATS_INCIDENCIA, incidencia.visibilitat)}
              readOnly
              disabled
              className={`${inputClass} opacity-70 cursor-not-allowed`}
            />
          </label>
        )}

        <label className="text-sm text-muted flex flex-col gap-1">
          Comentari:
          <textarea
            value={newComment}
            onChange={(e) => setNewComment(e.target.value)}
            rows={3}
            className={`${inputClass} w-full resize-y`}
            placeholder="Afegeix una observació..."
          />
        </label>

        <div className="flex gap-2">
          <button
            type="submit"
            disabled={isSubmitting}
            className={`${primaryButtonClass} flex-1 disabled:opacity-70`}
          >
            {isSubmitting ? "Guardant..." : "Guardar"}
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              onCancel();
            }}
            className={`${secondaryButtonClass} flex-1`}
          >
            Cancel·lar
          </button>
        </div>
      </div>
    </form>
  );
}
