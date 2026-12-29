import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

import { FederationAnnouncementsRepository } from "../db/repositories/federationAnnouncementsRepository.js";
import { logger } from "../utils/logger.js";

const log = logger.child({ module: "federation", operation: "attachments" });

/** Només ids segurs: el camí del fitxer mai no surt de l'id del comunicat. */
const SAFE_ID = /^[A-Za-z0-9_-]+$/;

/**
 * Directori dels adjunts dels comunicats (ADR 0041). Sense `DB_PATH` és
 * `back/data/attachments/` (al contenidor `/app/data/attachments/`); amb
 * `DB_PATH` (tests i E2E) és un directori `attachments` al costat de la BD.
 */
export function attachmentsDirectory(): string {
  if (process.env.DB_PATH) {
    return path.join(path.dirname(path.resolve(process.env.DB_PATH)), "attachments");
  }
  return path.resolve(import.meta.dirname, "../../data/attachments");
}

/** Camí del fitxer d'un adjunt, derivat només de l'id del comunicat. */
export function attachmentFilePath(announcementId: string): string {
  if (!SAFE_ID.test(announcementId)) {
    throw new Error(`Id de comunicat no vàlid per a un adjunt: ${announcementId}`);
  }
  return path.join(attachmentsDirectory(), announcementId);
}

/** Llista els noms del directori; `null` si encara no existeix. */
function listAttachmentNames(dir: string): string[] | null {
  try {
    return fs.readdirSync(dir);
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") {
      return null;
    }
    throw err;
  }
}

/**
 * Escriu l'adjunt de manera atòmica: un fitxer temporal al mateix directori i
 * un `rename` final. Així un lector mai no veu un fitxer a mitges.
 */
export function writeAttachmentFile(announcementId: string, bytes: Buffer): void {
  const target = attachmentFilePath(announcementId);
  fs.mkdirSync(path.dirname(target), { recursive: true, mode: 0o700 });
  const temp = `${target}.tmp-${randomUUID()}`;
  try {
    fs.writeFileSync(temp, bytes, { mode: 0o600 });
    fs.renameSync(temp, target);
  } catch (err) {
    fs.rmSync(temp, { force: true });
    throw err;
  }
}

/** Contingut del fitxer d'un adjunt; `null` si no hi és. */
export function readAttachmentFile(announcementId: string): Buffer | null {
  try {
    return fs.readFileSync(attachmentFilePath(announcementId));
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") {
      return null;
    }
    throw err;
  }
}

/**
 * Esborra el fitxer si existeix. Un error no tomba la mutació: la reconciliació
 * diària el netejarà quan pugui.
 */
export function removeAttachmentFile(announcementId: string): void {
  try {
    fs.rmSync(attachmentFilePath(announcementId), { force: true });
  } catch (err) {
    log.warn({ err, announcementId }, "No s'ha pogut esborrar el fitxer de l'adjunt");
  }
}

export function removeAttachmentFiles(announcementIds: Iterable<string>): void {
  for (const announcementId of announcementIds) {
    removeAttachmentFile(announcementId);
  }
}

export interface AttachmentStorageStats {
  count: number;
  bytes: number;
}

/** Nombre i bytes dels fitxers del directori d'adjunts. */
export function attachmentStorageStats(): AttachmentStorageStats {
  const dir = attachmentsDirectory();
  const names = listAttachmentNames(dir);
  if (!names) {
    return { count: 0, bytes: 0 };
  }
  let count = 0;
  let bytes = 0;
  for (const name of names) {
    try {
      const stat = fs.statSync(path.join(dir, name));
      if (stat.isFile()) {
        count += 1;
        bytes += stat.size;
      }
    } catch {
      // Un fitxer que desapareix mentre es compta no ha de fer fallar el resum.
    }
  }
  return { count, bytes };
}

/**
 * Reconciliació: esborra els fitxers que no corresponen a cap adjunt de la BD
 * (inclosos temporals d'una escriptura interrompuda). Els adjunts amb fila a
 * la BD però sense fitxer es queden com a tals i la descàrrega respon 404.
 */
export function reconcileAttachmentFiles(): { removed: number; kept: number } {
  const known = new Set(FederationAnnouncementsRepository.findAnnouncementAttachmentIds());
  const dir = attachmentsDirectory();
  const names = listAttachmentNames(dir);
  if (!names) {
    return { removed: 0, kept: 0 };
  }
  let removed = 0;
  let kept = 0;
  for (const name of names) {
    if (known.has(name)) {
      kept += 1;
      continue;
    }
    try {
      fs.rmSync(path.join(dir, name), { recursive: true, force: true });
      removed += 1;
    } catch (err) {
      log.warn({ err, file: name }, "No s'ha pogut esborrar un adjunt orfe");
    }
  }
  return { removed, kept };
}
