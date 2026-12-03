import fs from "node:fs";

import { afterEach, describe, expect, it } from "vitest";

import type { DatabaseHandle } from "../src/db/database.js";
import { runMigrations } from "../src/db/migrate.js";
import { adfs } from "../src/db/schema.js";
import { discardTempDatabase, openTempDatabase } from "./helpers/tempDatabase.js";

const opened: Array<{ handle: DatabaseHandle; dbPath: string }> = [];

/** Una BD temporal buida; es tanca i s'esborra al final del test. */
function open(): { handle: DatabaseHandle; dbPath: string } {
  const temp = openTempDatabase("unit");
  opened.push(temp);
  return temp;
}

function tableExists(handle: DatabaseHandle, name: string): boolean {
  return !!handle.sqlite
    .prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?")
    .get(name);
}

function countAdfs(handle: DatabaseHandle): number {
  const row = handle.sqlite.prepare("SELECT count(*) AS c FROM adfs").get() as { c: number };
  return row.c;
}

afterEach(() => {
  for (const { handle, dbPath } of opened.splice(0)) {
    discardTempDatabase(handle, dbPath);
  }
});

describe("createDatabase", () => {
  it("crea el fitxer i aplica els pragmas de cada connexió", () => {
    const { handle, dbPath } = open();

    expect(fs.existsSync(dbPath)).toBe(true);
    expect(handle.sqlite.pragma("foreign_keys", { simple: true })).toBe(1);
    expect(handle.sqlite.pragma("journal_mode", { simple: true })).toBe("wal");
  });

  it("cada instància és una BD independent", () => {
    const migrated = open();
    const empty = open();

    runMigrations(migrated.handle);

    expect(tableExists(migrated.handle, "adfs")).toBe(true);
    expect(tableExists(empty.handle, "adfs")).toBe(false);
  });
});

describe("runMigrations", () => {
  it("deixa l'esquema aplicat i es pot tornar a executar", () => {
    const { handle } = open();

    runMigrations(handle);
    runMigrations(handle);

    expect(tableExists(handle, "hidrants")).toBe(true);
    // El pragma queda activat després de migrar.
    expect(handle.sqlite.pragma("foreign_keys", { simple: true })).toBe(1);
  });
});

describe("inTransaction", () => {
  it("desfà les escriptures si la funció llança", () => {
    const { handle } = open();
    runMigrations(handle);

    expect(() =>
      handle.inTransaction(() => {
        handle.db
          .insert(adfs)
          .values({ id: 901, nom: "ADF que no ha de quedar", osm_relations: [] })
          .run();
        throw new Error("fallada a mitges");
      }),
    ).toThrow("fallada a mitges");

    expect(countAdfs(handle)).toBe(0);
  });
});
