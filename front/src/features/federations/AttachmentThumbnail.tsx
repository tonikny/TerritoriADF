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
    // `<object>` queda bloquejat per la CSP de producció (`object-src 'none'`);
    // un iframe del mateix origen sí que hi passa i el navegador hi pinta el PDF.
    return (
      <span className="block h-16 w-24 shrink-0 overflow-hidden rounded border border-border bg-soft">
        <iframe
          src={`${url}#toolbar=0&navpanes=0&scrollbar=0&view=FitH`}
          title={filename}
          aria-label={filename}
          className="pointer-events-none block h-16 w-24 border-0"
        />
      </span>
    );
  }
  return null;
}
