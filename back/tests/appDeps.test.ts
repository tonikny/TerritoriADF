import bcrypt from "bcryptjs";
import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { runMigrations } from "../src/db/migrate.js";
import { getDatabase, setDatabase } from "../src/db/index.js";
import { adfs, users } from "../src/db/schema.js";
import { createTestApp, loginCookie } from "./helpers/app.js";
import { resetWorld, TEST_PASSWORD } from "./helpers/db.js";
import { discardTempDatabase, openTempDatabase } from "./helpers/tempDatabase.js";

const { handle: injected, dbPath } = openTempDatabase("deps");
runMigrations(injected);

/** BD del fitxer de test: `resetWorld()` al `beforeEach` l'omple amb el món de partida. */
const fileDatabase = getDatabase();

afterAll(() => {
  setDatabase(fileDatabase);
  discardTempDatabase(injected, dbPath);
});

function countUsers(handle: typeof injected): number {
  const row = handle.sqlite.prepare("SELECT count(*) AS c FROM users").get() as { c: number };
  return row.c;
}

beforeEach(() => {
  resetWorld();
});

describe("buildApp({ database })", () => {
  it("serveix la sessió des de la BD injectada i no toca la del fitxer", async () => {
    injected.db.insert(adfs).values({ id: 951, nom: "ADF injectada", osm_relations: [] }).run();
    injected.db
      .insert(users)
      .values({
        id: "user-injectat",
        username: "admin-injectat",
        password_hash: bcrypt.hashSync(TEST_PASSWORD, 4),
        role: "admin",
        adf_id: null,
      })
      .run();

    const usersBefore = countUsers(fileDatabase);
    const app = await createTestApp({ database: injected });
    try {
      const cookie = await loginCookie(app, "admin-injectat");
      const me = await app.inject({
        method: "GET",
        url: "/api/auth/me",
        headers: { cookie },
      });

      expect(me.statusCode).toBe(200);
      expect(me.json<{ user: { id: string } }>().user.id).toBe("user-injectat");
      // L'aplicació ha escrit i llegit només a la BD injectada.
      expect(countUsers(fileDatabase)).toBe(usersBefore);
    } finally {
      await app.close();
      setDatabase(fileDatabase);
    }
  });
});
