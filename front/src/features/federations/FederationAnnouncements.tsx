import { useState } from "react";
import { toast } from "react-toastify";
import type { FederationAnnouncement } from "@territoriadf/contracts/federations";

import { useAdf } from "@/contexts/AdfContext";
import { ActionGlyph } from "@/shared/ui/Glyphs";
import { iconButtonClass, primaryButtonClass, secondaryButtonClass } from "@/styles/uiStyles";
import { adfLabel } from "@/utils/adfLabel";
import { AnnouncementForm } from "./AnnouncementForm";
import { useAnnouncementMutations, useAnnouncements, useMyFederation } from "./useFederations";

function formatDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  return date.toLocaleString("ca-ES", { dateStyle: "medium", timeStyle: "short" });
}

/** Comunicats de la federació de l'usuari i accés ràpid a les seves ADFs. */
export function FederationAnnouncements({
  federationId,
  canManage,
}: {
  federationId: number;
  canManage: boolean;
}) {
  const { adfs, setActiveAdf } = useAdf();
  const myFederation = useMyFederation();
  const announcementsQuery = useAnnouncements(federationId);
  const mutations = useAnnouncementMutations(federationId);
  const [form, setForm] = useState<"new" | FederationAnnouncement | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const federation = myFederation.data?.federation ?? null;
  const announcements = announcementsQuery.data ?? [];

  const submit = async (input: { titol: string; cos: string }) => {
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
          initial={form === "new" ? undefined : { titol: form.titol, cos: form.cos }}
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

      {federation && federation.adfs.length > 0 && (
        <div className="flex flex-col gap-1">
          <span className="text-xs text-muted">ADFs federades</span>
          <div className="flex flex-wrap gap-1.5">
            {federation.adfs.map((adf) => (
              <button
                key={adf.id}
                type="button"
                onClick={() => {
                  const target = adfs.find((item) => item.id === adf.id);
                  if (target) {
                    setActiveAdf(target);
                    toast.info(`${adfLabel(adf.id, adf.nom)} seleccionada`);
                  }
                }}
                className={secondaryButtonClass}
              >
                {adfLabel(adf.id, adf.nom)}
              </button>
            ))}
          </div>
          <p className="m-0 text-xs text-muted">
            En una altra ADF de la federació només es veuen les dades compartides, no les privades.
          </p>
        </div>
      )}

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
          </p>
          <p className="m-0 mt-2 text-sm text-ink whitespace-pre-wrap">{announcement.cos}</p>
        </article>
      ))}
    </section>
  );
}
