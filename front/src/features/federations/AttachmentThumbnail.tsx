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
  // La CSP de producció (`object-src 'none'`) bloqueja `<object>`; un iframe del mateix origen hi passa.
  if (mimeType === "application/pdf") {
    return (
      <iframe
        src={`${url}#toolbar=0&navpanes=0&scrollbar=0&view=FitH`}
        title={filename}
        className="pointer-events-none block h-16 w-24 shrink-0 rounded border border-border bg-soft"
      />
    );
  }
  return null;
}
