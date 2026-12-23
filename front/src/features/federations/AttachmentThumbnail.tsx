/** Miniatura d'un adjunt: imatge si ho és i vista incrustada per als PDF. */
export function AttachmentThumbnail({
  url,
  mimeType,
  filename,
}: {
  url: string;
  mimeType: string;
  filename: string;
}) {
  if (mimeType.startsWith("image/")) {
    return (
      <img
        src={url}
        alt={filename}
        className="block h-16 w-24 shrink-0 rounded border border-border bg-soft object-cover"
      />
    );
  }
  if (mimeType === "application/pdf") {
    return (
      <span className="block h-16 w-24 shrink-0 overflow-hidden rounded border border-border bg-soft">
        <object
          data={url}
          type="application/pdf"
          title={filename}
          aria-label={filename}
          className="pointer-events-none block h-16 w-24"
        >
          <span className="flex h-full w-full items-center justify-center text-xs font-semibold text-muted">
            PDF
          </span>
        </object>
      </span>
    );
  }
  return null;
}
