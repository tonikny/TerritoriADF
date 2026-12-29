import fs from "node:fs";
import path from "node:path";

import { attachmentStorageStats } from "./federationAttachmentStore.js";

/** Mida de la BD (i del WAL): el creixement que es paga. */
export function databaseBytes(): number | null {
  const pathToDb =
    process.env.DB_PATH ?? path.resolve(import.meta.dirname, "../../data/territoriadf.db");
  try {
    let total = fs.statSync(pathToDb).size;
    try {
      total += fs.statSync(`${pathToDb}-wal`).size;
    } catch {
      // Sense WAL o amb el fitxer tancat: només compta el .db.
    }
    return total;
  } catch {
    return null;
  }
}

export interface StorageStats {
  databaseBytes: number | null;
  attachmentCount: number;
  attachmentBytes: number;
  /** BD + WAL + adjunts: el que ocupa `back/data/`. */
  totalBytes: number | null;
}

/** Mida de tot el que viu sota `back/data/` (BD, WAL i adjunts). */
export function storageStats(): StorageStats {
  const db = databaseBytes();
  const attachments = attachmentStorageStats();
  return {
    databaseBytes: db,
    attachmentCount: attachments.count,
    attachmentBytes: attachments.bytes,
    totalBytes: db === null ? null : db + attachments.bytes,
  };
}
