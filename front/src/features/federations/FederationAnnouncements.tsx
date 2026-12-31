import { useEffect, useState } from "react";
import { toast } from "react-toastify";
import type { FederationAdf, FederationAnnouncement } from "@territoriadf/contracts/federations";

import { useLocalStorage } from "@/shared/hooks/useLocalStorage";
import { primaryButtonClass, roleSurfaceClass, secondaryButtonClass } from "@/styles/uiStyles";
import type { RoleTone } from "@/styles/uiStyles";
import { storageKey } from "@/utils/storageKeys";
import { AnnouncementCard } from "./AnnouncementCard";
import { AnnouncementFilters } from "./AnnouncementFilters";
import {
  ANNOUNCEMENTS_PAGE_SIZE,
  filterAnnouncements,
  isAnnouncementFilter,
  type AnnouncementFilter,
} from "./announcementFilters";
import { linkedAnnouncementId } from "./announcementLink";
import { announcementAttachmentUrl } from "./api";
import { AnnouncementForm, type AnnouncementInput } from "./AnnouncementForm";
import { errorMessage } from "./errorMessage";
import { useAnnouncementMutations, useAnnouncements, useMyFederation } from "./useFederations";

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("No s'ha pogut llegir el fitxer"));
    reader.readAsDataURL(file);
  });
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
  /** To de les accions de gestió: blau per a coordinació, vermell per a administració. */
  tone?: RoleTone | undefined;
  federation?: { nom: string; adfs: FederationAdf[] } | null;
}) {
  const formClass = tone ? `space-y-3 p-3 ${roleSurfaceClass(tone)}` : "space-y-3";
  const myFederation = useMyFederation(federationProp === undefined);
  const announcementsQuery = useAnnouncements(federationId);
  const mutations = useAnnouncementMutations(federationId);
  const [form, setForm] = useState<"new" | FederationAnnouncement | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [storedFilter, setFilter] = useLocalStorage(storageKey("announcements_filter"), "all");
  const filter = isAnnouncementFilter(storedFilter) ? storedFilter : "all";
  const [search, setSearch] = useState("");
  const [visibleCount, setVisibleCount] = useState(ANNOUNCEMENTS_PAGE_SIZE);

  const federation =
    federationProp !== undefined ? federationProp : (myFederation.data?.federation ?? null);
  const announcements = announcementsQuery.data ?? [];
  const linkedId = linkedAnnouncementId();
  const filtered = filterAnnouncements(announcements, filter, search);
  // L'enllaç de Telegram sempre és visible, encara que quedi més enllà del límit.
  const linkedIndex = linkedId === null ? -1 : filtered.findIndex((item) => item.id === linkedId);
  const shown = filtered.slice(0, Math.max(visibleCount, linkedIndex + 1));

  // Enllaç des de Telegram: quan la llista és a punt, porta el comunicat a la vista.
  useEffect(() => {
    if (linkedId === null || announcementsQuery.isPending) {
      return;
    }
    document.getElementById(`comunicat-${linkedId}`)?.scrollIntoView?.({ block: "center" });
  }, [linkedId, announcementsQuery.isPending, announcementsQuery.data]);

  const submit = async (input: AnnouncementInput) => {
    if (form === null) {
      return;
    }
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
      } else {
        await mutations.update.mutateAsync({ id: form.id, input: body });
        toast.success("Comunicat actualitzat.");
      }
      setForm(null);
    } catch (error) {
      toast.error(errorMessage(error, "No s'ha pogut desar el comunicat."));
    } finally {
      setSubmitting(false);
    }
  };

  const markRead = async (announcement: FederationAnnouncement) => {
    try {
      await mutations.markRead.mutateAsync(announcement.id);
    } catch (error) {
      toast.error(errorMessage(error, "No s'ha pogut marcar com a llegit."));
    }
  };
  const changeFilter = (value: AnnouncementFilter) => {
    setFilter(value);
    setVisibleCount(ANNOUNCEMENTS_PAGE_SIZE);
  };
  const changeSearch = (value: string) => {
    setSearch(value);
    setVisibleCount(ANNOUNCEMENTS_PAGE_SIZE);
  };
  const markAllRead = async () => {
    try {
      await mutations.markAllRead.mutateAsync();
    } catch (error) {
      toast.error(errorMessage(error, "No s'han pogut marcar com a llegits."));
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
      toast.error(errorMessage(error, "No s'ha pogut esborrar l'adjunt."));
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
      toast.error(errorMessage(error, "No s'ha pogut esborrar el comunicat."));
    }
  };

  const loaded = !announcementsQuery.isPending && !announcementsQuery.error;

  if (form !== null) {
    return (
      <section className={formClass}>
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
                  all_adfs: form.all_adfs,
                  adf_ids: form.adfs.map((adf) => adf.id),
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
    <section className="space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h4 className="m-0 text-sm font-semibold">Comunicats</h4>
          {federation && <p className="m-0 text-xs text-muted">{federation.nom}</p>}
        </div>
        <div className="flex flex-wrap items-center justify-end gap-2">
          {announcements.some((announcement) => announcement.read_at === null) && (
            <button
              type="button"
              onClick={() => void markAllRead()}
              className="m-0 cursor-pointer border-0 bg-transparent p-0 text-xs font-semibold text-primary hover:underline"
            >
              Marca-ho tot com a llegit
            </button>
          )}
          {canManage && (
            <span className={tone ? `inline-flex p-1 ${roleSurfaceClass(tone)}` : "inline-flex"}>
              <button type="button" onClick={() => setForm("new")} className={primaryButtonClass}>
                Nou comunicat
              </button>
            </span>
          )}
        </div>
      </div>

      {announcements.length > 0 && (
        <AnnouncementFilters
          filter={filter}
          search={search}
          onFilterChange={changeFilter}
          onSearchChange={changeSearch}
        />
      )}
      {announcementsQuery.isPending && <p className="text-sm text-muted">Carregant comunicats…</p>}
      {announcementsQuery.error && (
        <p role="alert" className="text-sm text-alert">
          No s'han pogut carregar els comunicats.
        </p>
      )}
      {loaded && announcements.length === 0 && (
        <p className="text-sm text-muted">Encara no hi ha comunicats.</p>
      )}
      {loaded && announcements.length > 0 && shown.length === 0 && (
        <p className="text-sm text-muted">Cap comunicat coincideix amb el filtre.</p>
      )}

      {shown.map((announcement) => (
        <AnnouncementCard
          key={announcement.id}
          announcement={announcement}
          federationId={federationId}
          canManage={canManage}
          tone={tone}
          linked={announcement.id === linkedId}
          autoMarkRead={filter === "all"}
          onEdit={setForm}
          onRemove={(item) => void remove(item)}
          onMarkRead={(item) => void markRead(item)}
        />
      ))}
      {shown.length < filtered.length && (
        <button
          type="button"
          onClick={() => setVisibleCount((count) => count + ANNOUNCEMENTS_PAGE_SIZE)}
          className={`${secondaryButtonClass} self-start`}
        >
          Carrega'n més
        </button>
      )}
    </section>
  );
}
