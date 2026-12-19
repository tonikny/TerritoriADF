import { useState, type FormEvent } from "react";

import { inputClass, primaryButtonClass, secondaryButtonClass } from "@/styles/uiStyles";

/** Formulari d'alta i edició d'un comunicat de federació. */
export function AnnouncementForm({
  initial,
  submitting,
  onSubmit,
  onCancel,
}: {
  initial?: { titol: string; cos: string } | undefined;
  submitting: boolean;
  onSubmit: (input: { titol: string; cos: string }) => Promise<void>;
  onCancel: () => void;
}) {
  const [titol, setTitol] = useState(initial?.titol ?? "");
  const [cos, setCos] = useState(initial?.cos ?? "");
  const [error, setError] = useState<string | null>(null);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!titol.trim() || !cos.trim()) {
      setError("Cal omplir el títol i el text del comunicat.");
      return;
    }
    setError(null);
    void onSubmit({ titol: titol.trim(), cos: cos.trim() });
  };

  return (
    <form
      onSubmit={submit}
      className="flex flex-col gap-3 border border-border rounded-lg p-3 bg-white"
    >
      <label className="flex flex-col gap-1 text-sm text-muted">
        Títol
        <input
          type="text"
          value={titol}
          maxLength={200}
          onChange={(event) => {
            setTitol(event.target.value);
            setError(null);
          }}
          className={inputClass}
        />
      </label>
      <label className="flex flex-col gap-1 text-sm text-muted">
        Text
        <textarea
          value={cos}
          maxLength={4000}
          rows={5}
          onChange={(event) => {
            setCos(event.target.value);
            setError(null);
          }}
          className={`${inputClass} resize-y h-28`}
        />
      </label>
      {error && (
        <p role="alert" className="m-0 text-sm text-alert">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <button
          type="submit"
          disabled={submitting}
          className={`${primaryButtonClass} flex-1 disabled:opacity-70`}
        >
          {submitting ? "Desant…" : initial ? "Desa els canvis" : "Publica el comunicat"}
        </button>
        <button type="button" onClick={onCancel} className={`${secondaryButtonClass} flex-1`}>
          Cancel·la
        </button>
      </div>
    </form>
  );
}
