import { PdfThumbnail } from "./PdfThumbnail";

/** Miniatura d'un adjunt: imatge si ho és i primera pàgina si és un PDF. */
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
    return <PdfThumbnail url={url} filename={filename} />;
  }
  return null;
}
