import { afterAll, describe, expect, it } from "vitest";

import { runMigrations } from "../src/db/migrate.js";
import { getDatabase, setDatabase } from "../src/db/index.js";
import { AdfsRepository } from "../src/db/repositories/adfsRepository.js";
import { discardTempDatabase, openTempDatabase } from "./helpers/tempDatabase.js";

const { handle, dbPath } = openTempDatabase("repos");
runMigrations(handle);

/** BD del fitxer de test (la que obre `src/db/index.ts` amb `DB_PATH`). */
const fileDatabase = getDatabase();

afterAll(() => {
  setDatabase(fileDatabase);
  discardTempDatabase(handle, dbPath);
});

describe("repositoris amb una BD injectada", () => {
  it("llegeixen i escriuen a la BD activa, no a la del fitxer", () => {
    setDatabase(handle);
    try {
      AdfsRepository.create({ id: 950, nom: "ADF injectada", osm_relations: ["R950"] });

      expect(AdfsRepository.findById(950)?.nom).toBe("ADF injectada");
    } finally {
      setDatabase(fileDatabase);
    }

    // La BD del fitxer de test no ha vist res d'això.
    expect(AdfsRepository.findById(950)).toBeUndefined();
  });
});
