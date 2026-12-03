import path from "path";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";

import type { DatabaseHandle } from "./database.js";
import { foreignKeyViolations } from "./pragmas.js";
import { logger } from "../utils/logger.js";

const log = logger.child({ module: "db", operation: "migrate" });

/** Migracions generades per Drizzle (`drizzle-kit generate`). */
const MIGRATIONS_FOLDER = path.resolve(import.meta.dirname, "../../drizzle");

/**
 * Aplica les migracions de `drizzle/` a una connexió ja oberta.
 *
 * És l'únic lloc on viu el procediment: el fan servir `scripts/migrate.ts` i el
 * setup de la suite (`tests/setupDb.ts`) perquè no n'hi hagi dues còpies.
 *
 * Les migracions que canvien una acció ON DELETE reconstrueixen la taula
 * (SQLite no permet alterar una FK): CREATE + còpia + DROP + RENAME. Amb
 * `foreign_keys` actiu, el DROP d'una taula pare fa un DELETE implícit i les
 * cascades esborrarien files filles tot just copiades. El migrador de Drizzle
 * ho executa tot dins d'una transacció, on `PRAGMA foreign_keys` no té cap
 * efecte, així que el desactivem a la connexió i el tornem a activar en acabar
 * (procediment recomanat per SQLite).
 */
export function runMigrations(handle: Pick<DatabaseHandle, "db" | "sqlite">): void {
  handle.sqlite.pragma("foreign_keys = OFF");
  try {
    migrate(handle.db, { migrationsFolder: MIGRATIONS_FOLDER });
  } finally {
    handle.sqlite.pragma("foreign_keys = ON");
  }

  // Activar el pragma no valida les files que ja hi eren: ho comprovem i ho
  // deixem al log. No fem fallar l'arrencada, perquè una BD amb òrfens
  // heretats ha de poder arrencar per netejar-los (`npm run db:check`).
  const violations = foreignKeyViolations(handle.sqlite);
  if (violations.length > 0) {
    log.error(
      { count: violations.length, sample: violations.slice(0, 10) },
      "❌ Hi ha files amb claus foranes òrfenes: executa `npm run db:check`",
    );
  } else {
    log.info("✅ Integritat referencial correcta.");
  }
}
