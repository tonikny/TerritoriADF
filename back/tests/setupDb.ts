import { afterAll } from "vitest";

import { runMigrations } from "../src/db/migrate.js";
import { discardTempDatabase, openTempDatabase } from "./helpers/tempDatabase.js";

/**
 * BD pròpia de cada fitxer de test.
 *
 * Vitest executa cada fitxer en un procés aïllat (`pool: "forks"`), així que
 * aquesta configuració corre una vegada per fitxer i pot fixar `DB_PATH` abans
 * que el fitxer importi `src/db/index.ts`. El resultat és que cada fitxer té la
 * seva BD ja migrada i els fitxers poden córrer en paral·lel sense veure's les
 * dades (`vitest.config.ts`, `fileParallelism: true`).
 */
const { handle, dbPath } = openTempDatabase("file");
try {
  runMigrations(handle);
} finally {
  handle.close();
}

// Abans que el fitxer de test importi res de `src/`.
process.env.DB_PATH = dbPath;

afterAll(async () => {
  // Importació dinàmica: `src/db/index.ts` obre la BD en carregar-se i ha de
  // veure el `DB_PATH` que acabem de fixar.
  const { closeDatabase } = await import("../src/db/index.js");
  try {
    closeDatabase();
  } catch {
    // El test pot haver restaurat una altra BD.
  }
  discardTempDatabase(handle, dbPath);
});
