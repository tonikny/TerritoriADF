import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  FEDERATION_ATTACHMENT_MAX_BYTES,
  FEDERATION_ATTACHMENT_TYPES,
  type FederationAdf,
} from "@territoriadf/contracts/federations";

import { ActionGlyph } from "@/shared/ui/Glyphs";
import {
  iconButtonClass,
  inputClass,
  primaryButtonClass,
  secondaryButtonClass,
} from "@/styles/uiStyles";
import { adfLabel } from "@/utils/adfLabel";
import { AttachmentThumbnail } from "./AttachmentThumbnail";

export type AnnouncementInput = {
  titol: string;
  cos: string;
  /** `null` vol dir totes les ADFs de la federació. */
  adf_ids: number[] | null;
  attachment?: File | null;
};

/** Formulari d'alta i edició d'un comunicat de federació. */
export function AnnouncementForm({
  initial,
  attachmentUrl,
  adfs,
  submitting,
  onSubmit,
  onCancel,
  onRemoveAttachment,
}: {
  initial?:
    | {
        titol: string;
        cos: string;
        all_adfs: boolean;
        adf_ids: number[];
        attachment?: { filename: string; mime_type: string } | null;
      }
    | undefined;
  attachmentUrl?: string | null;
  adfs: FederationAdf[];
  submitting: boolean;
  onSubmit: (input: AnnouncementInput) => Promise<void>;
  onCancel: () => void;
  /** Només quan s'edita un comunicat amb adjunt: la X el treu del servidor. */
  onRemoveAttachment?: (() => void) | undefined;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [titol, setTitol] = useState(initial?.titol ?? "");
  const [cos, setCos] = useState(initial?.cos ?? "");
  const [allAdfs, setAllAdfs] = useState(initial?.all_adfs ?? true);
  const [adfIds, setAdfIds] = useState<number[]>(initial?.adf_ids ?? []);
  const [attachment, setAttachment] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const url = previewUrl;
    return () => {
      if (url && typeof URL.revokeObjectURL === "function") {
        URL.revokeObjectURL(url);
      }
    };
  }, [previewUrl]);

  const chooseAttachment = (file: File | null) => {
    setAttachment(file);
    setPreviewUrl(
      file && typeof URL.createObjectURL === "function" ? URL.createObjectURL(file) : null,
    );
    setError(null);
  };

  const toggleAdf = (adfId: number) => {
    setAdfIds((current) =>
      current.includes(adfId) ? current.filter((id) => id !== adfId) : [...current, adfId],
    );
    setError(null);
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!titol.trim() || !cos.trim()) {
      setError("Cal omplir el títol i el text del comunicat.");
      return;
    }
    if (!allAdfs && adfIds.length === 0) {
      setError("Tria com a mínim una ADF destinatària.");
      return;
    }
    if (attachment) {
      if (!(FEDERATION_ATTACHMENT_TYPES as readonly string[]).includes(attachment.type)) {
        setError("L'adjunt ha de ser un PDF o una imatge (JPG, PNG o WebP).");
        return;
      }
      if (attachment.size > FEDERATION_ATTACHMENT_MAX_BYTES) {
        setError("L'adjunt és massa gran (màxim 2 MB).");
        return;
      }
    }
    setError(null);
    void onSubmit({
      titol: titol.trim(),
      cos: cos.trim(),
      adf_ids: allAdfs ? null : adfIds,
      attachment,
    });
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
      <div className="flex flex-col gap-1 text-sm text-muted">
        <span>Adjunt (PDF o imatge, màxim 2 MB)</span>
        <input
          ref={inputRef}
          type="file"
          aria-label="Adjunt (PDF o imatge, màxim 2 MB)"
          accept={FEDERATION_ATTACHMENT_TYPES.join(",")}
          onChange={(event) => {
            chooseAttachment(event.target.files?.[0] ?? null);
            event.target.value = "";
          }}
          className="sr-only"
        />
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className={`${secondaryButtonClass} self-start`}
        >
          {attachment || initial?.attachment ? "Canviar el fitxer" : "Tria un fitxer"}
        </button>
        {attachment && previewUrl && (
          <span className="mt-1 flex items-center gap-2">
            <AttachmentThumbnail
              url={previewUrl}
              mimeType={attachment.type}
              filename={attachment.name}
            />
            <span className="min-w-0 break-all text-xs text-muted">{attachment.name}</span>
          </span>
        )}
        {initial?.attachment && !attachment && (
          <span className="mt-1 flex items-start gap-2">
            <span className="flex flex-col gap-1">
              {attachmentUrl && (
                <AttachmentThumbnail
                  url={attachmentUrl}
                  mimeType={initial.attachment.mime_type}
                  filename={initial.attachment.filename}
                />
              )}
              <span className="break-all text-xs text-muted">{initial.attachment.filename}</span>
            </span>
            {onRemoveAttachment && (
              <button
                type="button"
                onClick={onRemoveAttachment}
                aria-label="Treu l'adjunt"
                title="Treu l'adjunt"
                className={`${iconButtonClass} border-alert/40 text-alert`}
              >
                <ActionGlyph name="close" />
              </button>
            )}
          </span>
        )}
      </div>
      <fieldset className="m-0 flex flex-col gap-1 border-0 p-0 text-sm text-muted">
        <legend className="p-0">ADFs destinatàries</legend>
        <label className="flex items-center gap-2 text-ink">
          <input
            type="checkbox"
            checked={allAdfs}
            onChange={() => {
              setAllAdfs((current) => !current);
              setError(null);
            }}
          />
          Totes les ADFs de la federació
        </label>
        {!allAdfs &&
          adfs.map((adf) => (
            <label key={adf.id} className="flex items-center gap-2 text-ink">
              <input
                type="checkbox"
                checked={adfIds.includes(adf.id)}
                onChange={() => toggleAdf(adf.id)}
              />
              {adfLabel(adf.id, adf.nom)}
            </label>
          ))}
      </fieldset>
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
