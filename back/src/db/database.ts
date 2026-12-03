import fs from "fs";
import path from "path";
import Database from "better-sqlite3";
import { drizzle, type BetterSQLite3Database } from "drizzle-orm/better-sqlite3";
import * as schema from "./schema.js";
import { logger } from "../utils/logger.js";
import { applyPragmas } from "./pragmas.js";

/** Connexió Drizzle amb l'esquema del projecte. */
export type Db = BetterSQLite3Database<typeof schema>;

/**
 * Una BD oberta: la connexió crua de SQLite, la instància de Drizzle i les
 * operacions que necessiten les dues (transacció i tancament).
 *
 * És el que retorna `createDatabase()` i el que `buildApp({ database })` rep.
 * Aquest mòdul no té efectes en importar-se: obrir una BD és sempre una crida
 * explícita, així que un script o un test pot treballar amb el fitxer que vol.
 */
export interface DatabaseHandle {
  readonly sqlite: Database.Database;
  readonly db: Db;
  /** Diverses escriptures com una sola transacció. */
  inTransaction<T>(fn: () => T): T;
  close(): void;
}

/**
 * Obre (o crea) la BD del camí indicat i hi aplica els pragmas de cada
 * connexió. El directori es crea si no existeix.
 */
export function createDatabase(dbPath: string): DatabaseHandle {
  const resolved = path.resolve(dbPath);
  fs.mkdirSync(path.dirname(resolved), { recursive: true });

  const sqlite = new Database(resolved);
  try {
    applyPragmas(sqlite);
  } catch (err) {
    sqlite.close();
    throw err;
  }
  const db = drizzle(sqlite, { schema });

  return {
    sqlite,
    db,
    inTransaction<T>(fn: () => T): T {
      return db.transaction(() => fn());
    },
    close(): void {
      sqlite.close();
    },
  };
}

// El volum a Docker està a /app/data, que a local és back/data
const DATA_DIR = path.resolve(import.meta.dirname, "../../data");
const DB_FILENAME = "territoriadf.db";
const LEGACY_DB_FILENAME = "hidrants.db";

// Amb WAL la BD viu en tres fitxers, que s'han de moure junts: si el journal es
// queda enrere, el fitxer renombrat apareix sense les últimes transaccions.
const DB_FILE_SUFFIXES = ["", "-wal", "-shm"];

/**
 * Renombra la BD de la fase anterior (`hidrants.db`) al nom actual.
 *
 * S'executa a l'arrencada, abans d'obrir la connexió, així que val igual per a
 * un `npm run dev` local i per al contenidor del servidor: el primer backend que
 * arrenqui després del desplegament migra el fitxer i no cal cap pas manual. Si
 * ja existeix la BD nova no es toca res; si hi ha les dues, mana la nova i la
 * vella es conserva perquè qui administra la pugui revisar.
 */
function migrateLegacyDatabase(dbPath: string): void {
  const legacyPath = path.join(DATA_DIR, LEGACY_DB_FILENAME);
  if (!fs.existsSync(legacyPath)) {
    return;
  }

  if (fs.existsSync(dbPath)) {
    logger.warn(
      { legacy: legacyPath, current: dbPath },
      "Hi ha la BD antiga i la nova: es fa servir la nova i la vella no es toca",
    );
    return;
  }

  for (const suffix of DB_FILE_SUFFIXES) {
    const from = `${legacyPath}${suffix}`;
    if (fs.existsSync(from)) {
      fs.renameSync(from, `${dbPath}${suffix}`);
    }
  }

  logger.info({ from: LEGACY_DB_FILENAME, to: DB_FILENAME }, "BD renombrada al nom actual");
}

/**
 * Camí de la BD del procés: `DB_PATH` mana (tests i eines d'operació) i, sense
 * la variable, s'usa `data/territoriadf.db` amb el renombratge de la BD antiga.
 */
export function defaultDatabasePath(): string {
  if (process.env.DB_PATH) {
    return path.resolve(process.env.DB_PATH);
  }

  const dbPath = path.join(DATA_DIR, DB_FILENAME);
  // El renombratge només té sentit per a la BD per defecte.
  migrateLegacyDatabase(dbPath);
  return dbPath;
}

/** Obre la BD del procés (`DB_PATH` o el fitxer de sempre). */
export function openDefaultDatabase(): DatabaseHandle {
  return createDatabase(defaultDatabasePath());
}
