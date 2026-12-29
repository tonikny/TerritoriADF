import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { createDatabase, type DatabaseHandle } from "../../src/db/database.js";

/**
 * Obre una BD temporal buida (sense migrar) per a un test.
 *
 * Cada fitxer té el seu propi directori temporal `territoriadf-vitest-*`, que és
 * el prefix que exigeix la barrera de seguretat de `tests/helpers/db.ts`. La BD
 * i el directori d'adjunts (al costat de la BD) viuen dins d'aquest directori.
 */
export function openTempDatabase(label: string): { handle: DatabaseHandle; dbPath: string } {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `territoriadf-vitest-${label}-`));
  const dbPath = path.join(dir, "territoriadf.db");
  return { handle: createDatabase(dbPath), dbPath };
}

/** Tanca la connexió (si encara és oberta) i esborra el directori temporal sencer. */
export function discardTempDatabase(handle: DatabaseHandle, dbPath: string): void {
  try {
    handle.close();
  } catch {
    // Ja tancada pel propi test.
  }
  const dir = path.dirname(dbPath);
  if (path.basename(dir).startsWith("territoriadf-vitest-")) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
