import { useRef, useState, type FormEvent } from "react";

import { adfLabel } from "@/utils/adfLabel";
import { FieldError } from "@/shared/ui/FieldError";
import { fieldErrorProps, useFocusFirstError, type FieldErrors } from "@/shared/ui/fieldErrors";
import {
  inputClass,
  primaryButtonClass,
  roleSurfaceClass,
  secondaryButtonClass,
} from "@/styles/uiStyles";
import { adfDraftErrors } from "./adfDraft";
import type { AdfDraft, DraftMode } from "./adfDraft";

/** Alta i edició comparteixen camps; només canvia el número (fix a l'edició). */
export function AdfDraftForm({
  mode,
  draft,
  submitting,
  onChange,
  onSubmit,
  onCancel,
}: {
  mode: DraftMode;
  draft: AdfDraft;
  submitting: boolean;
  onChange: (patch: Partial<AdfDraft>) => void;
  onSubmit: (e: FormEvent) => void | Promise<void>;
  onCancel: () => void;
}) {
  const [errors, setErrors] = useState<FieldErrors>({});
  const formRef = useRef<HTMLFormElement>(null);
  useFocusFirstError(formRef, errors);

  return (
    <form
      ref={formRef}
      noValidate
      onSubmit={(e) => {
        const next = adfDraftErrors(draft, mode);
        setErrors(next);
        if (Object.keys(next).length > 0) {
          e.preventDefault();
          return;
        }
        void onSubmit(e);
      }}
      className={`${roleSurfaceClass("admin")} shadow-control p-3 mt-2 mb-3`}
    >
      <div className="text-sm font-semibold mb-2">
        {mode === "create" ? "Nova ADF" : `Modificar ${adfLabel(Number(draft.numero), draft.nom)}`}
      </div>
      <label className="block text-sm text-muted mb-2">
        Número d'ADF:
        <input
          id="adf-numero"
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          maxLength={3}
          value={draft.numero}
          disabled={mode === "edit"}
          onChange={(e) => {
            onChange({ numero: e.target.value.replace(/\D/g, "").slice(0, 3) });
            setErrors({});
          }}
          placeholder="---"
          className={`${inputClass} bg-white disabled:bg-soft disabled:text-muted`}
          required
          {...fieldErrorProps("adf-numero", errors)}
        />
      </label>
      <FieldError field="adf-numero" errors={errors} />
      <label className="block text-sm text-muted mb-2">
        Nom:
        <input
          id="adf-nom"
          type="text"
          value={draft.nom}
          onChange={(e) => {
            onChange({ nom: e.target.value });
            setErrors({});
          }}
          placeholder="ADF ..."
          className={`${inputClass} bg-white`}
          required
          {...fieldErrorProps("adf-nom", errors)}
        />
      </label>
      <FieldError field="adf-nom" errors={errors} />
      <label className="block text-sm text-muted mb-1">
        Relacions OSM:
        <input
          id="adf-relations"
          type="text"
          value={draft.relations}
          onChange={(e) => {
            onChange({ relations: e.target.value });
            setErrors({});
          }}
          placeholder="R345695, R345699"
          className={`${inputClass} bg-white`}
          required
          {...fieldErrorProps("adf-relations", errors, "adf-relations-hint")}
        />
      </label>
      <FieldError field="adf-relations" errors={errors} />
      <p id="adf-relations-hint" className="m-0 mb-2 text-xs text-muted">
        Separa les relacions per comes. Els límits territorials es calculen automàticament en desar.
      </p>
      <div className="flex gap-2 mt-1">
        <button
          type="submit"
          disabled={submitting}
          className={`${primaryButtonClass} flex-1 disabled:opacity-70`}
        >
          {submitting ? "Guardant..." : mode === "create" ? "Crear" : "Guardar"}
        </button>
        <button type="button" onClick={onCancel} className={`${secondaryButtonClass} flex-1`}>
          Cancel·la
        </button>
      </div>
    </form>
  );
}
