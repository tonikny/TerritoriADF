import type Database from "better-sqlite3";

import { openDefaultDatabase, type DatabaseHandle, type Db } from "./database.js";

/**
 * Connexió activa del procés.
 *
 * L'aplicació obre una sola BD per procés i SQLite amb `better-sqlite3` és
 * síncrona, així que no cal un contenidor per petició: n'hi ha prou que la
 * connexió es decideixi en un sol lloc i que tots els repositoris la llegeixin
 * d'aquí. `buildApp({ database })` la canvia per l'aplicació que es construeix,
 * i els tests en poden apuntar una altra a una BD temporal.
 *
 * Els `export let` són bindings vius: qui fa `import { db }` veu sempre la
 * connexió activa, també després d'un `setDatabase()`.
 */
let active: DatabaseHandle = openDefaultDatabase();

export let db: Db = active.db;
export let sqlite: Database.Database = active.sqlite;

/** Connexió activa (per desar-la i restaurar-la en un test o un script). */
export function getDatabase(): DatabaseHandle {
  return active;
}

/**
 * Passa a treballar amb una altra BD. No tanca l'anterior: qui l'ha oberta és
 * qui la tanca (vegeu `close()` de `DatabaseHandle`).
 */
export function setDatabase(next: DatabaseHandle): void {
  active = next;
  db = next.db;
  sqlite = next.sqlite;
}

/** Tanca la connexió activa (aturada ordenada del procés). */
export function closeDatabase(): void {
  active.close();
}

/**
 * Executa diverses operacions de repositori com una sola transacció. Els
 * serveis que han de fer un conjunt d'escriptures atòmic (p. ex. el pull
 * d'OSM) la fan servir sense importar `db` ni l'esquema.
 */
export function inTransaction<T>(fn: () => T): T {
  return active.inTransaction(fn);
}
