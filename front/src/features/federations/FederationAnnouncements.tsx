import { useState } from "react";
import { toast } from "react-toastify";
import type { FederationAdf, FederationAnnouncement } from "@territoriadf/contracts/federations";

import { ActionGlyph } from "@/shared/ui/Glyphs";
import { iconButtonClass, primaryButtonClass } from "@/styles/uiStyles";
import { adfLabel } from "@/utils/adfLabel";
import { AnnouncementForm, type AnnouncementInput } from "./AnnouncementForm";
import { useAnnouncementMutations, useAnnouncements, useMyFederation } from "./useFederations";

function formatDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  return date.toLocaleString("ca-ES", { dateStyle: "medium", timeStyle: "short" });
}

/** Comunicats de la federació de l'usuari (o de la federació triada per l'admin). */
export function FederationAnnouncements({
  federationId,
  canManage,
  federation: federationProp,
}: {
  federationId: number;
  canManage: boolean;
  federation?: { nom: string; adfs: FederationAdf[] } | null;
}) {
  const myFederation = useMyFederation(federationProp === undefined);
  const announcementsQuery = useAnnouncements(federationId);
  const mutations = useAnnouncementMutations(federationId);
  const [form, setForm] = useState<"new" | FederationAnnouncement | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const federation =
    federationProp !== undefined ? federationProp : (myFederation.data?.federation ?? null);
  const announcements = announcementsQuery.data ?? [];

  const submit = async (input: AnnouncementInput) => {
    setSubmitting(true);
    try {
      if (form === "new") {
        await mutations.create.mutateAsync(input);
        toast.success("Comunicat creat.");
      } else if (form) {
        await mutations.update.mutateAsync({ id: form.id, input });
        toast.success("Comunicat actualitzat.");
      }
      setForm(null);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No s'ha pogut desar el comunicat.");
    } finally {
      setSubmitting(false);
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
      <section className="space-y-3">
        <h4 className="m-0 text-sm font-semibold">
          {form === "new" ? "Nou comunicat" : "Edita el comunicat"}
        </h4>
        <AnnouncementForm
          initial={
            form === "new" ? undefined : { titol: form.titol, cos: form.cos, adf_id: form.adf_id }
          }
          adfs={federation?.adfs ?? []}
          submitting={submitting}
          onSubmit={submit}
          onCancel={() => setForm(null)}
        />
      </section>
    );
  }

  return (
    <section className="space-y-3">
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
        <article key={announcement.id} className="border border-border rounded-lg p-3 bg-white">
          <div className="flex items-start justify-between gap-2">
            <h5 className="m-0 text-sm font-semibold text-ink">{announcement.titol}</h5>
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
          <p className="m-0 mt-1 text-xs text-muted">
            {announcement.autor ?? "—"} · {formatDate(announcement.creat_at)}
            {announcement.adf_id !== null && (
              <>
                {" · "}
                {announcement.adf_nom
                  ? `Per a ${adfLabel(announcement.adf_id, announcement.adf_nom)}`
                  : `Per a l'ADF ${announcement.adf_id}`}
              </>
            )}
          </p>
          <p className="m-0 mt-2 text-sm text-ink whitespace-pre-wrap">{announcement.cos}</p>
        </article>
      ))}
    </section>
  );
}
