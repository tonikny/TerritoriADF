import { randomUUID } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { createDatabase, type DatabaseHandle } from "../../src/db/database.js";

/** Amb WAL la BD viu en tres fitxers; s'han d'esborrar junts. */
const DB_SUFFIXES = ["", "-wal", "-shm"];

/**
 * Obre una BD temporal buida (sense migrar) per a un test.
 *
 * El nom porta el PID i un UUID, i el prefix `territoriadf-vitest` que exigeix
 * la barrera de seguretat de `tests/helpers/db.ts`.
 */
export function openTempDatabase(label: string): { handle: DatabaseHandle; dbPath: string } {
  const dbPath = path.join(os.tmpdir(), `territoriadf-vitest-${label}-${randomUUID()}.db`);
  return { handle: createDatabase(dbPath), dbPath };
}

/** Tanca la connexió (si encara és oberta) i esborra la BD i els seus journals. */
export function discardTempDatabase(handle: DatabaseHandle, dbPath: string): void {
  try {
    handle.close();
  } catch {
    // Ja tancada pel propi test.
  }
  for (const suffix of DB_SUFFIXES) {
    fs.rmSync(`${dbPath}${suffix}`, { force: true });
  }
}
