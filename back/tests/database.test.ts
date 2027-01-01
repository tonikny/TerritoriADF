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

describe("taules STRICT (0019)", () => {
  /** Taules de l'aplicació; la de Drizzle (`__drizzle_migrations`) queda fora. */
  function appTables(handle: DatabaseHandle): Array<{ name: string; sql: string }> {
    return handle.sqlite
      .prepare(
        "SELECT name, sql FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '\\_\\_%' ESCAPE '\\'",
      )
      .all() as Array<{ name: string; sql: string }>;
  }

  it("totes les taules de l'aplicació són STRICT i la integritat es manté", () => {
    const { handle } = open();

    runMigrations(handle);

    const tables = appTables(handle);
    expect(tables.map((table) => table.name)).toHaveLength(29);
    expect(
      tables.filter((table) => !/\bSTRICT\s*$/i.test(table.sql)).map((table) => table.name),
    ).toEqual([]);
    expect(handle.sqlite.pragma("foreign_key_check")).toEqual([]);
    expect(handle.sqlite.pragma("integrity_check", { simple: true })).toBe("ok");
  });

  it("rebutja un valor del tipus equivocat", () => {
    const { handle } = open();
    runMigrations(handle);

    expect(() =>
      handle.sqlite
        .prepare(
          "INSERT INTO adfs (id, nom, osm_relations) VALUES ('no-sóc-un-número', 'ADF', '[]')",
        )
        .run(),
    ).toThrow(/datatype mismatch|cannot store/i);
  });
});

describe("claus CHECK (0020)", () => {
  /** Una BD migrada i buida, llesta per provar una restricció. */
  function migrated(): DatabaseHandle {
    const { handle } = open();
    runMigrations(handle);
    return handle;
  }

  it("accepta els valors de les llistes i rebutja la resta", () => {
    const handle = migrated();

    handle.sqlite
      .prepare(
        "INSERT INTO hidrants (id, lat, lon, sync_status) VALUES ('ok', 41.6, 1.5, 'REVIEW')",
      )
      .run();

    expect(() =>
      handle.sqlite
        .prepare(
          "INSERT INTO hidrants (id, lat, lon, sync_status) VALUES ('dolent', 41.6, 1.5, 'INVENTAT')",
        )
        .run(),
    ).toThrow(/CHECK constraint failed/);
  });

  it("rebutja coordenades fora de rang, rols i entitats desconeguts", () => {
    const handle = migrated();

    expect(() =>
      handle.sqlite.prepare("INSERT INTO hidrants (id, lat, lon) VALUES ('fora', 200, 1.5)").run(),
    ).toThrow(/CHECK constraint failed/);

    expect(() =>
      handle.sqlite
        .prepare(
          "INSERT INTO users (id, username, password_hash, role) VALUES ('u', 'u', 'x', 'superadmin')",
        )
        .run(),
    ).toThrow(/CHECK constraint failed/);

    expect(() =>
      handle.sqlite
        .prepare(
          "INSERT INTO audit_log (at, actor_id, action, entity, summary) VALUES ('2026-01-01T00:00:00Z', 'u', 'prova', 'no_existeix', 'prova')",
        )
        .run(),
    ).toThrow(/CHECK constraint failed/);
  });

  it("rebutja un job amb kind o status desconeguts", () => {
    const handle = migrated();

    handle.sqlite
      .prepare(
        "INSERT INTO jobs (id, kind, status, requested_by) VALUES ('j-ok', 'osm_push', 'queued', 'u')",
      )
      .run();

    expect(() =>
      handle.sqlite
        .prepare(
          "INSERT INTO jobs (id, kind, status, requested_by) VALUES ('j-kind', 'inventat', 'queued', 'u')",
        )
        .run(),
    ).toThrow(/CHECK constraint failed/);

    expect(() =>
      handle.sqlite
        .prepare(
          "INSERT INTO jobs (id, kind, status, requested_by) VALUES ('j-status', 'osm_push', 'acabat', 'u')",
        )
        .run(),
    ).toThrow(/CHECK constraint failed/);
  });

  it("rebutja una agenda amb tipus foraster o fi anterior a l'inici", () => {
    const handle = migrated();
    handle.sqlite
      .prepare("INSERT INTO adfs (id, nom, osm_relations) VALUES (278, 'ADF 278', '[]')")
      .run();

    const base = "INSERT INTO agenda_events (id, adf_id, titol, tipus, inici, fi) VALUES ";
    expect(() =>
      handle.sqlite
        .prepare(
          `${base} ('a1', 278, 'Prova', 'inventat', '2026-12-16T09:00:00Z', '2026-12-16T10:00:00Z')`,
        )
        .run(),
    ).toThrow(/CHECK constraint failed/);
    expect(() =>
      handle.sqlite
        .prepare(
          `${base} ('a2', 278, 'Prova', 'altre', '2026-12-16T11:00:00Z', '2026-12-16T10:00:00Z')`,
        )
        .run(),
    ).toThrow(/CHECK constraint failed/);
    handle.sqlite
      .prepare(
        `${base} ('a3', 278, 'Prova', 'altre', '2026-12-16T09:00:00Z', '2026-12-16T10:00:00Z')`,
      )
      .run();
    const withReminder =
      "INSERT INTO agenda_events (id, adf_id, titol, tipus, inici, fi, recordatori_minuts) VALUES ";
    expect(() =>
      handle.sqlite
        .prepare(
          `${withReminder} ('a4', 278, 'Prova', 'altre', '2026-12-16T09:00:00Z', '2026-12-16T10:00:00Z', 0)`,
        )
        .run(),
    ).toThrow(/CHECK constraint failed/);
    expect(() =>
      handle.sqlite
        .prepare(
          `${withReminder} ('a5', 278, 'Prova', 'altre', '2026-12-16T09:00:00Z', '2026-12-16T10:00:00Z', 10081)`,
        )
        .run(),
    ).toThrow(/CHECK constraint failed/);
    handle.sqlite
      .prepare(
        `${withReminder} ('a6', 278, 'Prova', 'altre', '2026-12-16T09:00:00Z', '2026-12-16T10:00:00Z', 60)`,
      )
      .run();
  });

  it("rebutja una tasca amb feta fora de 0/1 o una data no vàlida", () => {
    const handle = migrated();
    handle.sqlite
      .prepare("INSERT INTO adfs (id, nom, osm_relations) VALUES (278, 'ADF 278', '[]')")
      .run();

    handle.sqlite
      .prepare("INSERT INTO agenda_tasks (id, adf_id, titol) VALUES ('t-ok', 278, 'Prova')")
      .run();
    handle.sqlite
      .prepare(
        "INSERT INTO agenda_tasks (id, adf_id, titol, data) VALUES ('t-data', 278, 'Prova', '2026-12-16')",
      )
      .run();

    expect(() =>
      handle.sqlite
        .prepare(
          "INSERT INTO agenda_tasks (id, adf_id, titol, feta) VALUES ('t-feta', 278, 'Prova', 2)",
        )
        .run(),
    ).toThrow(/CHECK constraint failed/);
    expect(() =>
      handle.sqlite
        .prepare(
          "INSERT INTO agenda_tasks (id, adf_id, titol, data) VALUES ('t-mala', 278, 'Prova', '16/12/2026')",
        )
        .run(),
    ).toThrow(/CHECK constraint failed/);
  });

  it("esborrar un usuari, una tasca o un esdeveniment esborra les seves assignacions i assistències", () => {
    const handle = migrated();
    handle.sqlite
      .prepare("INSERT INTO adfs (id, nom, osm_relations) VALUES (278, 'ADF 278', '[]')")
      .run();
    handle.sqlite
      .prepare("INSERT INTO users (id, username, password_hash) VALUES ('u1', '278/001', 'x')")
      .run();
    handle.sqlite
      .prepare("INSERT INTO users (id, username, password_hash) VALUES ('u2', '278/002', 'x')")
      .run();
    handle.sqlite
      .prepare("INSERT INTO agenda_tasks (id, adf_id, titol) VALUES ('t-278', 278, 'Prova')")
      .run();
    handle.sqlite
      .prepare(
        "INSERT INTO agenda_task_assignees (task_id, user_id) VALUES ('t-278', 'u1'), ('t-278', 'u2')",
      )
      .run();
    handle.sqlite
      .prepare(
        "INSERT INTO agenda_events (id, adf_id, titol, tipus, inici, fi) VALUES ('e-278', 278, 'Prova', 'altre', '2026-12-16T09:00:00Z', '2026-12-16T10:00:00Z')",
      )
      .run();
    handle.sqlite
      .prepare(
        "INSERT INTO agenda_event_attendees (event_id, user_id) VALUES ('e-278', 'u1'), ('e-278', 'u2')",
      )
      .run();

    handle.sqlite.prepare("DELETE FROM users WHERE id = 'u1'").run();
    const afterUser = handle.sqlite
      .prepare("SELECT user_id FROM agenda_task_assignees WHERE task_id = 't-278'")
      .all() as Array<{ user_id: string }>;
    expect(afterUser).toEqual([{ user_id: "u2" }]);
    const attendeesAfterUser = handle.sqlite
      .prepare("SELECT user_id FROM agenda_event_attendees WHERE event_id = 'e-278'")
      .all() as Array<{ user_id: string }>;
    expect(attendeesAfterUser).toEqual([{ user_id: "u2" }]);

    handle.sqlite.prepare("DELETE FROM agenda_tasks WHERE id = 't-278'").run();
    handle.sqlite.prepare("DELETE FROM agenda_events WHERE id = 'e-278'").run();
    const remaining = handle.sqlite
      .prepare("SELECT count(*) AS c FROM agenda_task_assignees")
      .get() as { c: number };
    const remainingAttendees = handle.sqlite
      .prepare("SELECT count(*) AS c FROM agenda_event_attendees")
      .get() as { c: number };
    expect(remaining.c).toBe(0);
    expect(remainingAttendees.c).toBe(0);
  });

  it("rebutja una agenda de federació inconsistent i la esborra amb la federació", () => {
    const handle = migrated();
    handle.sqlite.prepare("INSERT INTO federations (id, nom) VALUES (1, 'Comarcal')").run();
    handle.sqlite
      .prepare("INSERT INTO adfs (id, nom, osm_relations) VALUES (278, 'ADF 278', '[]')")
      .run();

    const base =
      "INSERT INTO agenda_events (id, adf_id, federation_id, titol, tipus, inici, fi, visibilitat) VALUES ";
    expect(() =>
      handle.sqlite
        .prepare(
          `${base} ('f1', 278, NULL, 'Federació', 'assemblea', '2026-12-16T09:00:00Z', '2026-12-16T10:00:00Z', 'FEDERACIO')`,
        )
        .run(),
    ).toThrow(/CHECK constraint failed/);
    expect(() =>
      handle.sqlite
        .prepare(
          `${base} ('f2', 278, 1, 'Privada', 'assemblea', '2026-12-16T09:00:00Z', '2026-12-16T10:00:00Z', 'ADF_PRIVADA')`,
        )
        .run(),
    ).toThrow(/CHECK constraint failed/);
    handle.sqlite
      .prepare(
        `${base} ('f3', 278, 1, 'Federació', 'assemblea', '2026-12-16T09:00:00Z', '2026-12-16T10:00:00Z', 'FEDERACIO')`,
      )
      .run();

    handle.sqlite.prepare("DELETE FROM federations WHERE id = 1").run();
    const rows = handle.sqlite.prepare("SELECT id FROM agenda_events").all() as Array<{
      id: string;
    }>;
    expect(rows).toEqual([]);
  });

  it("rebutja un punt d'interès amb icona, visibilitat o coordenades fora de regla i s'esborra amb l'ADF", () => {
    const handle = migrated();
    handle.sqlite
      .prepare("INSERT INTO adfs (id, nom, osm_relations) VALUES (278, 'ADF 278', '[]')")
      .run();

    const base = "INSERT INTO punts_interes (id, adf_id, titol, icona, lat, lon) VALUES ";
    handle.sqlite.prepare(`${base} ('p-ok', 278, 'Presa', '💧', 41.6, 1.5)`).run();
    handle.sqlite
      .prepare(
        "INSERT INTO punts_interes (id, adf_id, titol, icona, lat, lon, visibilitat) VALUES ('p-shared', 278, 'Trobada', '🤝', 41.6, 1.5, 'TOTES_ADFS')",
      )
      .run();

    expect(() =>
      handle.sqlite.prepare(`${base} ('p-icona', 278, 'Prova', 'inventat', 41.6, 1.5)`).run(),
    ).toThrow(/CHECK constraint failed/);
    expect(() =>
      handle.sqlite.prepare(`${base} ('p-titol', 278, '   ', '📌', 41.6, 1.5)`).run(),
    ).toThrow(/CHECK constraint failed/);
    expect(() =>
      handle.sqlite.prepare(`${base} ('p-lat', 278, 'Prova', '📌', 95, 1.5)`).run(),
    ).toThrow(/CHECK constraint failed/);
    expect(() =>
      handle.sqlite
        .prepare(
          "INSERT INTO punts_interes (id, adf_id, titol, icona, lat, lon, visibilitat) VALUES ('p-vis', 278, 'Prova', '📌', 41.6, 1.5, 'PUBLICA')",
        )
        .run(),
    ).toThrow(/CHECK constraint failed/);

    handle.sqlite.prepare("DELETE FROM adfs WHERE id = 278").run();
    const rows = handle.sqlite.prepare("SELECT count(*) AS c FROM punts_interes").get() as {
      c: number;
    };
    expect(rows.c).toBe(0);
  });

  it("rebutja comptadors negatius", () => {
    const handle = migrated();

    expect(() =>
      handle.sqlite
        .prepare(
          "INSERT INTO monitoring_issues (fingerprint, code, method, route, count, first_seen, last_seen) VALUES ('fp', 'INTERNAL_ERROR', 'GET', '/api/x', -1, '2026-01-01T00:00:00Z', '2026-01-01T00:00:00Z')",
        )
        .run(),
    ).toThrow(/CHECK constraint failed/);
  });

  it("rebutja rols de federació desconeguts i comunicats buits", () => {
    const handle = migrated();
    handle.sqlite.prepare("INSERT INTO federations (id, nom) VALUES (1, 'Comarcal')").run();
    handle.sqlite
      .prepare("INSERT INTO users (id, username, password_hash) VALUES ('u', 'u', 'x')")
      .run();

    expect(() =>
      handle.sqlite
        .prepare(
          "INSERT INTO federation_members (user_id, federation_id, role) VALUES ('u', 1, 'admin')",
        )
        .run(),
    ).toThrow(/CHECK constraint failed/);

    handle.sqlite
      .prepare(
        "INSERT INTO federation_members (user_id, federation_id, role) VALUES ('u', 1, 'federacio')",
      )
      .run();

    expect(() =>
      handle.sqlite
        .prepare(
          "INSERT INTO federation_announcements (id, federation_id, titol, cos) VALUES ('a', 1, '   ', 'text')",
        )
        .run(),
    ).toThrow(/CHECK constraint failed/);
  });

  it("esborrar una federació deixa adfs.federation_id a null", () => {
    const handle = migrated();
    handle.sqlite.prepare("INSERT INTO federations (id, nom) VALUES (1, 'Comarcal')").run();
    handle.sqlite
      .prepare(
        "INSERT INTO adfs (id, nom, osm_relations, federation_id) VALUES (278, 'ADF 278', '[]', 1)",
      )
      .run();

    handle.sqlite.prepare("DELETE FROM federations WHERE id = 1").run();

    const row = handle.sqlite.prepare("SELECT federation_id FROM adfs WHERE id = 278").get() as {
      federation_id: number | null;
    };
    expect(row.federation_id).toBeNull();
  });

  it("esborrar una ADF esborra les seves destinatàries i deixa les dels altres comunicats", () => {
    const handle = migrated();
    handle.sqlite.prepare("INSERT INTO federations (id, nom) VALUES (1, 'Comarcal')").run();
    handle.sqlite
      .prepare(
        "INSERT INTO adfs (id, nom, osm_relations, federation_id) VALUES (278, 'ADF 278', '[]', 1)",
      )
      .run();
    handle.sqlite
      .prepare(
        "INSERT INTO adfs (id, nom, osm_relations, federation_id) VALUES (279, 'ADF 279', '[]', 1)",
      )
      .run();
    handle.sqlite
      .prepare(
        "INSERT INTO federation_announcements (id, federation_id, titol, cos) VALUES ('only278', 1, 'Per a 278', 'Text')",
      )
      .run();
    handle.sqlite
      .prepare(
        "INSERT INTO federation_announcements (id, federation_id, titol, cos) VALUES ('both', 1, 'Per a les dues', 'Text')",
      )
      .run();
    handle.sqlite
      .prepare(
        "INSERT INTO federation_announcement_adfs (announcement_id, adf_id) VALUES ('only278', 278), ('both', 278), ('both', 279)",
      )
      .run();

    handle.sqlite.prepare("DELETE FROM adfs WHERE id = 278").run();

    const rows = handle.sqlite
      .prepare(
        "SELECT announcement_id, adf_id FROM federation_announcement_adfs ORDER BY announcement_id",
      )
      .all() as Array<{ announcement_id: string; adf_id: number }>;
    expect(rows).toEqual([{ announcement_id: "both", adf_id: 279 }]);
  });

  it("esborrar un comunicat esborra les seves lectures i el seu adjunt", () => {
    const handle = migrated();
    handle.sqlite.prepare("INSERT INTO federations (id, nom) VALUES (1, 'Comarcal')").run();
    handle.sqlite
      .prepare("INSERT INTO users (id, username, password_hash) VALUES ('u1', 'u1', 'x')")
      .run();
    handle.sqlite
      .prepare(
        "INSERT INTO federation_announcements (id, federation_id, titol, cos) VALUES ('a1', 1, 'Títol', 'Text')",
      )
      .run();
    handle.sqlite
      .prepare(
        "INSERT INTO federation_announcement_reads (announcement_id, user_id, read_at) VALUES ('a1', 'u1', '2026-12-20T10:00:00.000Z')",
      )
      .run();
    handle.sqlite
      .prepare(
        "INSERT INTO federation_announcement_attachments (announcement_id, filename, mime_type, size) VALUES ('a1', 'cartell.pdf', 'application/pdf', 4)",
      )
      .run();

    handle.sqlite.prepare("DELETE FROM federation_announcements WHERE id = 'a1'").run();

    const reads = handle.sqlite
      .prepare("SELECT count(*) AS c FROM federation_announcement_reads")
      .get() as { c: number };
    const attachments = handle.sqlite
      .prepare("SELECT count(*) AS c FROM federation_announcement_attachments")
      .get() as { c: number };
    expect(reads.c).toBe(0);
    expect(attachments.c).toBe(0);
  });

  it("rebutja el motiu retirat `preference` a map_engine_daily", () => {
    const handle = migrated();

    handle.sqlite
      .prepare(
        "INSERT INTO map_engine_daily (day, reason, count) VALUES ('2026-12-17', 'no-webgl2', 1)",
      )
      .run();

    expect(() =>
      handle.sqlite
        .prepare(
          "INSERT INTO map_engine_daily (day, reason, count) VALUES ('2026-12-17', 'preference', 1)",
        )
        .run(),
    ).toThrow(/CHECK constraint failed/);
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
