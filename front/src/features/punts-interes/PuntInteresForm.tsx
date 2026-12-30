import type React from "react";
import { useState } from "react";
import { toast } from "react-toastify";
import { can } from "@territoriadf/contracts/permissions";
import type {
  PuntInteresFeature,
  PuntInteresIcona,
  PuntInteresVisibilitat,
} from "@territoriadf/contracts/puntsInteres";

import { useAuth } from "@/contexts/AuthContext";
import { CoordinatesLabel } from "@/shared/ui/CoordinatesLabel";
import { ActionGlyph } from "@/shared/ui/Glyphs";
import {
  dangerButtonClass,
  inputClass,
  primaryButtonClass,
  roleSurfaceClass,
  secondaryButtonClass,
  selectClass,
} from "@/styles/uiStyles";
import { logError } from "@/utils/log";
import { ICONES_PUNT_INTERES, VISIBILITATS_PUNT_INTERES } from "@/utils/puntInteresConstants";
import { usePuntsInteres } from "./usePuntsInteres";

/**
 * Formulari per crear o editar un punt d'interès. El selector de visibilitat
 * només surt amb `publish_punt_interes`; qui no el té crea sempre privats i,
 * en editar un punt compartit, no envia la visibilitat perquè no canviï.
 */
export function PuntInteresForm({
  lat,
  lon,
  punt,
  onClose,
  onDeleted,
}: {
  lat: number;
  lon: number;
  punt?: PuntInteresFeature | undefined;
  onClose: () => void;
  /** Tancar la fitxa quan el punt ja no existeix; si falta, s'usa `onClose`. */
  onDeleted?: (() => void) | undefined;
}) {
  const { user } = useAuth();
  const { create, update, remove } = usePuntsInteres();
  const canPublish = can(user?.permissions, "publish_punt_interes");
  const canDelete = can(user?.permissions, "delete_punt_interes");
  const isEdit = punt !== undefined;
  const [titol, setTitol] = useState(punt?.properties.titol ?? "");
  const [descripcio, setDescripcio] = useState(punt?.properties.descripcio ?? "");
  const [icona, setIcona] = useState<PuntInteresIcona>(punt?.properties.icona ?? "📌");
  const [visibilitat, setVisibilitat] = useState<PuntInteresVisibilitat>(
    punt?.properties.visibilitat ?? "ADF_PRIVADA",
  );
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!titol.trim()) {
      setError("Escriu un títol per al punt d'interès.");
      return;
    }
    setError(null);
    setBusy(true);
    try {
      if (isEdit) {
        await update(punt.id, punt.properties.adf_id, {
          titol: titol.trim(),
          descripcio: descripcio.trim() || null,
          icona,
          lat,
          lon,
          ...(canPublish ? { visibilitat } : {}),
        });
        toast.success("Punt d'interès actualitzat");
      } else {
        await create({
          titol: titol.trim(),
          descripcio: descripcio.trim() || null,
          icona,
          lat,
          lon,
          ...(canPublish ? { visibilitat } : {}),
        });
        toast.success("Punt d'interès creat");
      }
      onClose();
    } catch (err) {
      logError("Error desant el punt d'interès", err);
      toast.error("No s'ha pogut desar el punt d'interès");
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!punt || !window.confirm("Vols esborrar aquest punt d'interès?")) {
      return;
    }
    setBusy(true);
    try {
      await remove(punt.id, punt.properties.adf_id);
      toast.success("Punt d'interès esborrat");
      (onDeleted ?? onClose)();
    } catch (err) {
      logError("Error esborrant el punt d'interès", err);
      toast.error("No s'ha pogut esborrar el punt d'interès");
    } finally {
      setBusy(false);
    }
  };

  return (
    <form
      noValidate
      onSubmit={(e) => {
        void handleSubmit(e);
      }}
      className="flex flex-col gap-2 px-2"
    >
      <CoordinatesLabel lat={lat} lon={lon} />
      {isEdit && (
        <p className="text-xs text-muted">
          Pots arrossegar el marcador del mapa per moure el punt.
        </p>
      )}

      <label className="text-sm text-muted">
        Títol del punt d'interès:
        <input
          type="text"
          value={titol}
          onChange={(e) => {
            setTitol(e.target.value);
            setError(null);
          }}
          placeholder="Ex: Presa d'aigua del camí"
          className={inputClass}
          required
        />
      </label>
      {error && <p className="text-xs text-alert">{error}</p>}

      <label className="text-sm text-muted">
        Icona:
        <select
          value={icona}
          onChange={(e) => setIcona(e.target.value as PuntInteresIcona)}
          className={selectClass}
        >
          {ICONES_PUNT_INTERES.map((i) => (
            <option key={i.value} value={i.value}>
              {i.value} {i.label}
            </option>
          ))}
        </select>
      </label>

      <label className="text-sm text-muted">
        Descripció:
        <textarea
          value={descripcio}
          onChange={(e) => setDescripcio(e.target.value)}
          placeholder="Detalls per als voluntaris..."
          maxLength={2000}
          rows={3}
          className={`${inputClass} resize-y`}
        />
      </label>

      {canPublish ? (
        <label className={`text-sm text-muted p-2 ${roleSurfaceClass("coord")}`}>
          Visibilitat:
          <select
            value={visibilitat}
            onChange={(e) => setVisibilitat(e.target.value as PuntInteresVisibilitat)}
            className={selectClass}
          >
            {VISIBILITATS_PUNT_INTERES.map((v) => (
              <option key={v.value} value={v.value}>
                {v.icon ? `${v.icon} ${v.label}` : v.label}
              </option>
            ))}
          </select>
        </label>
      ) : (
        <p className="text-sm text-muted">
          Visibilitat: <strong>🔒 Només la pròpia ADF</strong>
        </p>
      )}

      <div className="flex justify-between gap-2 mt-1">
        <button
          type="submit"
          disabled={busy}
          className={`${primaryButtonClass} flex-1 disabled:opacity-70 disabled:cursor-not-allowed`}
        >
          {busy ? "Desant..." : isEdit ? "Guardar" : "Crea el punt"}
        </button>
        <button type="button" onClick={onClose} className={`${secondaryButtonClass} flex-1`}>
          Cancel·lar
        </button>
      </div>

      {isEdit && canDelete && punt && (
        <div className={`p-2 ${roleSurfaceClass("coord")}`}>
          <button
            type="button"
            onClick={() => {
              void handleDelete();
            }}
            disabled={busy}
            className={`${dangerButtonClass} disabled:opacity-70`}
          >
            <ActionGlyph name="trash" />
            Esborra el punt
          </button>
        </div>
      )}
    </form>
  );
}
