import { FEDERATION_ATTACHMENT_MAX_BYTES } from "@territoriadf/contracts/federations";

/**
 * Comprovació dels bytes d'un adjunt: ha de coincidir amb el tipus declarat
 * (una imatge o un PDF de debò) i no superar la mida màxima. Els bytes d'un
 * tipus no poden fer-se passar per un altre.
 */
function attachmentMatchesType(bytes: Buffer, mimeType: string): boolean {
  switch (mimeType) {
    case "application/pdf":
      return bytes.subarray(0, 5).toString("latin1") === "%PDF-";
    case "image/png":
      return bytes
        .subarray(0, 8)
        .equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
    case "image/jpeg":
      return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
    case "image/webp":
      return (
        bytes.subarray(0, 4).toString("latin1") === "RIFF" &&
        bytes.subarray(8, 12).toString("latin1") === "WEBP"
      );
    default:
      return false;
  }
}

/** Decodifica el base64 del cos i valida mida, tipus i contingut. */
export function decodeAttachment(
  dataBase64: string,
  mimeType: string,
): { bytes: Buffer } | { error: string } {
  const normalized = dataBase64.replace(/^data:[^;,]+;base64,/, "");
  const bytes = Buffer.from(normalized, "base64");
  if (bytes.length === 0) {
    return { error: "El fitxer és buit" };
  }
  if (bytes.length > FEDERATION_ATTACHMENT_MAX_BYTES) {
    return { error: "El fitxer és massa gran (màxim 2 MB)" };
  }
  if (!attachmentMatchesType(bytes, mimeType)) {
    return { error: "El contingut del fitxer no correspon al tipus declarat" };
  }
  return { bytes };
}
