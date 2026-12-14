import { useRef, useState, type FormEvent } from "react";

import { fieldErrorProps, useFocusFirstError, type FieldErrors } from "@/shared/ui/fieldErrors";
import { FieldError } from "@/shared/ui/FieldError";
import { PasswordInput } from "@/shared/ui/PasswordInput";
import { inputClass, primaryButtonClass, secondaryButtonClass } from "@/styles/uiStyles";
import { passwordErrors } from "@/utils/passwordRules";
import type { PasswordDraft } from "./useUserManagement";

/** Canvi de la contrasenya pròpia: el backend demana la contrasenya actual. */
export function PasswordChangeForm({
  username,
  minPasswordLength,
  draft,
  submitting,
  onChange,
  onSubmit,
  onCancel,
}: {
  username: string;
  minPasswordLength: number;
  draft: PasswordDraft;
  submitting: boolean;
  onChange: (patch: Partial<PasswordDraft>) => void;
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
        const next = passwordErrors(draft, minPasswordLength);
        setErrors(next);
        if (Object.keys(next).length > 0) {
          e.preventDefault();
          return;
        }
        void onSubmit(e);
      }}
      className="border-t border-primary bg-soft p-3"
    >
      <div className="text-sm font-semibold mb-2">Canviar contrasenya · {username}</div>
      <label htmlFor="current-password" className="block text-sm text-muted mb-2">
        Contrasenya actual:
        <PasswordInput
          id="current-password"
          autoComplete="current-password"
          value={draft.current}
          onChange={(e) => {
            onChange({ current: e.target.value });
            setErrors({});
          }}
          className={`${inputClass} bg-white`}
          required
          {...fieldErrorProps("current-password", errors)}
        />
      </label>
      <FieldError field="current-password" errors={errors} />
      <label htmlFor="new-password" className="block text-sm text-muted mb-2">
        Nova contrasenya:
        <PasswordInput
          id="new-password"
          autoComplete="new-password"
          minLength={minPasswordLength}
          value={draft.next}
          onChange={(e) => {
            onChange({ next: e.target.value });
            setErrors({});
          }}
          className={`${inputClass} bg-white`}
          required
          {...fieldErrorProps("new-password", errors)}
        />
      </label>
      <FieldError field="new-password" errors={errors} />
      <label htmlFor="repeat-password" className="block text-sm text-muted mb-2">
        Repeteix la nova contrasenya:
        <PasswordInput
          id="repeat-password"
          autoComplete="new-password"
          minLength={minPasswordLength}
          value={draft.repeat}
          onChange={(e) => {
            onChange({ repeat: e.target.value });
            setErrors({});
          }}
          className={`${inputClass} bg-white`}
          required
          {...fieldErrorProps("repeat-password", errors)}
        />
      </label>
      <FieldError field="repeat-password" errors={errors} />
      <div className="flex gap-2 mt-1">
        <button
          type="submit"
          disabled={submitting}
          className={`${primaryButtonClass} flex-1 disabled:opacity-70`}
        >
          {submitting ? "Guardant..." : "Guardar"}
        </button>
        <button type="button" onClick={onCancel} className={`${secondaryButtonClass} flex-1`}>
          Cancel·la
        </button>
      </div>
    </form>
  );
}
