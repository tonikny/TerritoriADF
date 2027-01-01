import type { FederationAnnouncement } from "@territoriadf/contracts/federations";

import { ActionGlyph } from "@/shared/ui/Glyphs";
import { iconButtonClass, roleSurfaceClass } from "@/styles/uiStyles";
import type { RoleTone } from "@/styles/uiStyles";
import { adfLabel } from "@/utils/adfLabel";
import { AnnouncementAttachment } from "./AnnouncementAttachment";
import { AnnouncementBody } from "./AnnouncementBody";
import { announcementAttachmentUrl } from "./api";

function formatDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  return date.toLocaleString("ca-ES", { dateStyle: "medium", timeStyle: "short" });
}

/** Fitxa d'un comunicat a la llista: dades, adjunt, text i accions. */
export function AnnouncementCard({
  announcement,
  federationId,
  canManage,
  tone,
  linked,
  autoMarkRead,
  onEdit,
  onRemove,
  onMarkRead,
}: {
  announcement: FederationAnnouncement;
  federationId: number;
  canManage: boolean;
  /** To de les accions de gestió: blau per a coordinació, vermell per a administració. */
  tone?: RoleTone | undefined;
  /** Cert quan és el comunicat enllaçat des de Telegram. */
  linked: boolean;
  /** Marca'l en desplegar el text; amb el filtre de no llegits no, perquè desapareixeria. */
  autoMarkRead: boolean;
  onEdit: (announcement: FederationAnnouncement) => void;
  onRemove: (announcement: FederationAnnouncement) => void;
  onMarkRead: (announcement: FederationAnnouncement) => void;
}) {
  const adfReads = new Map(announcement.adf_reads.map((item) => [item.adf_id, item]));
  const readRecipients = announcement.adf_reads.filter((item) => item.read_count > 0).length;
  const totalRecipients = announcement.adfs.length;
  return (
    <article
      id={`comunicat-${announcement.id}`}
      className={`border border-border border-l-2 border-l-primary rounded-xl bg-white overflow-hidden ${
        linked ? "ring-2 ring-primary" : ""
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
          <div className={`flex shrink-0 gap-1.5 ${tone ? `p-1 ${roleSurfaceClass(tone)}` : ""}`}>
            <button
              type="button"
              onClick={() => onEdit(announcement)}
              aria-label={`Editar el comunicat ${announcement.titol}`}
              title="Editar el comunicat"
              className={iconButtonClass}
            >
              <ActionGlyph name="edit" />
            </button>
            <button
              type="button"
              onClick={() => onRemove(announcement)}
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
          {announcement.actualitzat_at !== announcement.creat_at &&
            ` · Actualitzat ${formatDate(announcement.actualitzat_at)}`}
        </p>
        {(announcement.all_adfs || announcement.adfs.length > 0) && (
          <details className="mt-1 text-xs text-muted">
            <summary className="cursor-pointer select-none">
              Destinataris
              {totalRecipients > 0 && ` (llegit per ${readRecipients}/${totalRecipients})`}
            </summary>
            {announcement.all_adfs && <p className="m-0 mt-1">Totes les ADFs de la federació</p>}
            <ul className="m-0 mt-1 list-none p-0">
              {announcement.adfs.map((adf) => {
                const adfRead = adfReads.get(adf.id);
                return (
                  <li key={adf.id} className="flex items-center gap-1">
                    {adfLabel(adf.id, adf.nom)}
                    {adfRead && (
                      <span className="ml-auto shrink-0">
                        {adfRead.read_count}/{adfRead.user_count}
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
          </details>
        )}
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
                onClick={() => onMarkRead(announcement)}
                className="m-0 cursor-pointer border-0 bg-transparent p-0 text-xs font-semibold text-primary hover:underline"
              >
                Marca com a llegit
              </button>
            )}
          </div>
        )}
        <AnnouncementBody
          text={announcement.cos}
          onExpand={
            announcement.read_at === null && autoMarkRead
              ? () => onMarkRead(announcement)
              : undefined
          }
        />
      </div>
    </article>
  );
}
