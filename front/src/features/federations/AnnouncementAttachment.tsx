import type { FederationAnnouncementAttachment as AttachmentMeta } from "@territoriadf/contracts/federations";

import { AttachmentThumbnail } from "./AttachmentThumbnail";

/** Adjunt publicat: botó amb miniatura per obrir-lo. */
export function AnnouncementAttachment({
  url,
  attachment,
}: {
  url: string;
  attachment: AttachmentMeta;
}) {
  return (
    <button
      type="button"
      onClick={() => window.open(url, "_blank", "noopener,noreferrer")}
      aria-label={`Obre l'adjunt ${attachment.filename}`}
      title="Obre l'adjunt"
      className="flex min-w-0 cursor-pointer items-center gap-2 border-0 bg-transparent p-0 text-left text-xs"
    >
      <AttachmentThumbnail
        url={url}
        mimeType={attachment.mime_type}
        filename={attachment.filename}
      />
    </button>
  );
}
