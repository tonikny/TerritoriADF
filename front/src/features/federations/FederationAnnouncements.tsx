import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { toast } from "react-toastify";
import type { FederationAdf, FederationAnnouncement } from "@territoriadf/contracts/federations";

import { ActionGlyph } from "@/shared/ui/Glyphs";
import { iconButtonClass, primaryButtonClass, roleSurfaceClass } from "@/styles/uiStyles";
import { adfLabel } from "@/utils/adfLabel";
import { AnnouncementAttachment } from "./AnnouncementAttachment";
import { linkedAnnouncementId } from "./announcementLink";
import { AnnouncementForm, type AnnouncementInput } from "./AnnouncementForm";
import { announcementAttachmentUrl } from "./api";
import { useAnnouncementMutations, useAnnouncements, useMyFederation } from "./useFederations";

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("No s'ha pogut llegir el fitxer"));
    reader.readAsDataURL(file);
  });
}

function formatDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  return date.toLocaleString("ca-ES", { dateStyle: "medium", timeStyle: "short" });
}

/** Text del comunicat: tres línies amb un botó per desplegar-lo si és llarg. */
function AnnouncementBody({ text }: { text: string }) {
  const ref = useRef<HTMLParagraphElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [clamped, setClamped] = useState(false);

  useLayoutEffect(() => {
    const element = ref.current;
    if (!element || expanded) {
      return;
    }
    const check = () => setClamped(element.scrollHeight > element.clientHeight + 1);
    check();
    if (typeof ResizeObserver === "undefined") {
      return;
    }
    const observer = new ResizeObserver(check);
    observer.observe(element);
    return () => observer.disconnect();
  }, [text, expanded]);

  return (
    <>
      <p
        ref={ref}
        className={`m-0 mt-2 text-sm text-ink whitespace-pre-wrap ${expanded ? "" : "line-clamp-3"}`}
      >
        {text}
      </p>
      {clamped && (
        <button
          type="button"
          onClick={() => setExpanded((value) => !value)}
          className="m-0 mt-1 p-0 bg-transparent border-0 text-xs font-semibold text-primary cursor-pointer hover:underline"
        >
          {expanded ? "Menys" : "Més…"}
        </button>
      )}
    </>
  );
}

/** Comunicats de la federació de l'usuari (o de la federació triada per l'admin). */
export function FederationAnnouncements({
  federationId,
  canManage,
  tone,
  federation: federationProp,
}: {
  federationId: number;
  canManage: boolean;
  /** Color de l'apartat: blau per a coordinació, vermell per a administració. */
  tone?: "coord" | "admin" | undefined;
  federation?: { nom: string; adfs: FederationAdf[] } | null;
}) {
  const sectionClass = tone ? `space-y-3 p-3 ${roleSurfaceClass(tone)}` : "space-y-3";
  const myFederation = useMyFederation(federationProp === undefined);
  const announcementsQuery = useAnnouncements(federationId);
  const mutations = useAnnouncementMutations(federationId);
  const [form, setForm] = useState<"new" | FederationAnnouncement | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const federation =
    federationProp !== undefined ? federationProp : (myFederation.data?.federation ?? null);
  const announcements = announcementsQuery.data ?? [];
  const linkedId = linkedAnnouncementId();

  // Enllaç des de Telegram: quan la llista és a punt, porta el comunicat a la vista.
  useEffect(() => {
    if (linkedId === null || announcementsQuery.isPending) {
      return;
    }
    document.getElementById(`comunicat-${linkedId}`)?.scrollIntoView?.({ block: "center" });
  }, [linkedId, announcementsQuery.isPending, announcementsQuery.data]);

  const submit = async (input: AnnouncementInput) => {
    setSubmitting(true);
    try {
      const { attachment: file, ...payload } = input;
      // L'adjunt viatja dins de la mateixa petició: si falla, no queda cap
      // comunicat a mitges ni un formulari obert que en crearia un altre.
      const body = file
        ? {
            ...payload,
            attachment: {
              filename: file.name,
              mime_type: file.type,
              data_base64: await fileToBase64(file),
            },
          }
        : payload;
      if (form === "new") {
        await mutations.create.mutateAsync(body);
        toast.success("Comunicat creat.");
      } else if (form) {
        await mutations.update.mutateAsync({ id: form.id, input: body });
        toast.success("Comunicat actualitzat.");
      } else {
        return;
      }
      setForm(null);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No s'ha pogut desar el comunicat.");
    } finally {
      setSubmitting(false);
    }
  };

  const markRead = async (announcement: FederationAnnouncement) => {
    try {
      await mutations.markRead.mutateAsync(announcement.id);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No s'ha pogut marcar com a llegit.");
    }
  };

  const removeFormAttachment = async (announcement: FederationAnnouncement) => {
    if (!window.confirm(`Treure l'adjunt del comunicat «${announcement.titol}»?`)) {
      return;
    }
    try {
      await mutations.removeAttachment.mutateAsync(announcement.id);
      setForm({ ...announcement, attachment: null });
      toast.success("Adjunt esborrat.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No s'ha pogut esborrar l'adjunt.");
    }
  };

  const remove = async (announcement: FederationAnnouncement) => {
    if (!window.confirm(`Esborrar el comunicat «${announcement.titol}»?`)) {
      return;
    }
    try {
      await mutations.remove.mutateAsync(announcement.id);
      toast.success("Comunicat esborrat.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No s'ha pogut esborrar el comunicat.");
    }
  };

  if (form !== null) {
    return (
      <section className={sectionClass}>
        <h4 className="m-0 text-sm font-semibold">
          {form === "new" ? "Nou comunicat" : "Edita el comunicat"}
        </h4>
        <AnnouncementForm
          initial={
            form === "new"
              ? undefined
              : {
                  titol: form.titol,
                  cos: form.cos,
                  adf_id: form.adf_id,
                  attachment: form.attachment,
                }
          }
          attachmentUrl={
            form === "new"
              ? null
              : form.attachment
                ? announcementAttachmentUrl(federationId, form.id, form.attachment.uploaded_at)
                : null
          }
          adfs={federation?.adfs ?? []}
          submitting={submitting}
          onSubmit={submit}
          onCancel={() => setForm(null)}
          onRemoveAttachment={
            form === "new" || form.attachment === null
              ? undefined
              : () => void removeFormAttachment(form)
          }
        />
      </section>
    );
  }

  return (
    <section className={sectionClass}>
      <div className="flex items-start justify-between gap-2">
        <div>
          <h4 className="m-0 text-sm font-semibold">Comunicats</h4>
          {federation && <p className="m-0 text-xs text-muted">{federation.nom}</p>}
        </div>
        {canManage && (
          <button type="button" onClick={() => setForm("new")} className={primaryButtonClass}>
            Nou comunicat
          </button>
        )}
      </div>

      {announcementsQuery.isPending && <p className="text-sm text-muted">Carregant comunicats…</p>}
      {announcementsQuery.error && (
        <p role="alert" className="text-sm text-alert">
          No s'han pogut carregar els comunicats.
        </p>
      )}
      {!announcementsQuery.isPending && !announcementsQuery.error && announcements.length === 0 && (
        <p className="text-sm text-muted">Encara no hi ha comunicats.</p>
      )}

      {announcements.map((announcement) => (
        <article
          key={announcement.id}
          id={`comunicat-${announcement.id}`}
          className={`border border-border border-l-2 border-l-primary rounded-xl bg-white overflow-hidden ${
            announcement.id === linkedId ? "ring-2 ring-primary" : ""
          }`}
        >
          <div className="flex items-start justify-between gap-2 bg-primary/20 px-4 py-2.5">
            <div className="flex min-w-0 flex-wrap items-center gap-1.5">
              <h5 className="m-0 text-base font-bold text-ink">{announcement.titol}</h5>
              {announcement.read_at === null && (
                <span className="rounded-full bg-primary px-1.5 py-0.5 text-[10px] font-semibold uppercase text-white">
                  Nou
                </span>
              )}
            </div>
            {canManage && (
              <div className="flex shrink-0 gap-1.5">
                <button
                  type="button"
                  onClick={() => setForm(announcement)}
                  aria-label={`Editar el comunicat ${announcement.titol}`}
                  title="Editar el comunicat"
                  className={iconButtonClass}
                >
                  <ActionGlyph name="edit" />
                </button>
                <button
                  type="button"
                  onClick={() => void remove(announcement)}
                  aria-label={`Esborrar el comunicat ${announcement.titol}`}
                  title="Esborrar el comunicat"
                  className={`${iconButtonClass} border-alert/40 text-alert`}
                >
                  <ActionGlyph name="trash" />
                </button>
              </div>
            )}
          </div>
          <div className="px-4 py-3">
            <p className="m-0 text-xs text-muted">
              {announcement.autor ?? "—"} · {formatDate(announcement.creat_at)}
              {announcement.adf_id !== null && (
                <>
                  {" · "}
                  {announcement.adf_nom
                    ? `Per a ${adfLabel(announcement.adf_id, announcement.adf_nom)}`
                    : `Per a l'ADF ${announcement.adf_id}`}
                </>
              )}
              {canManage && ` · Llegit per ${announcement.read_count}`}
            </p>
            {(announcement.attachment !== null || announcement.read_at === null) && (
              <div className="mt-1 flex flex-wrap items-center gap-3 text-xs">
                {announcement.attachment !== null && (
                  <AnnouncementAttachment
                    url={announcementAttachmentUrl(
                      federationId,
                      announcement.id,
                      announcement.attachment.uploaded_at,
                    )}
                    attachment={announcement.attachment}
                  />
                )}
                {announcement.read_at === null && (
                  <button
                    type="button"
                    onClick={() => void markRead(announcement)}
                    className="m-0 cursor-pointer border-0 bg-transparent p-0 text-xs font-semibold text-primary hover:underline"
                  >
                    Marca com a llegit
                  </button>
                )}
              </div>
            )}
            <AnnouncementBody text={announcement.cos} />
          </div>
        </article>
      ))}
    </section>
  );
}
