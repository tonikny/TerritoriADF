/**
 * Lector de la sèrie de capacitat del host (pas 9).
 *
 * El host deixa una línia JSON cada 5 min; el lector n'ha de treure la finestra
 * de 30 min i la projecció de disc de la sèrie diària. No toca la xarxa ni el
 * rellotge: tot són fitxers en un directori temporal.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import { hostSeriesState, readHostSnapshot } from "../src/services/hostSeries.js";

const dirs: string[] = [];

function stateDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "tadf-host-"));
  dirs.push(dir);
  return dir;
}

function write(dir: string, name: string, rows: unknown[]): void {
  fs.writeFileSync(path.join(dir, name), `${rows.map((row) => JSON.stringify(row)).join("\n")}\n`);
}

function sample(at: string, extra: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    at,
    ncpu: 8,
    load1_pcpu: 0.2,
    psi_mem_full_avg10: 0,
    swap_used_pct: 10,
    swap_in_kbs: 0,
    swap_out_kbs: 0,
    oom_kills: 0,
    fs_max_used_pct: 50,
    fs_max_mnt: "/",
    ...extra,
  };
}

afterEach(() => {
  for (const dir of dirs.splice(0)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe("readHostSnapshot", () => {
  it("sense fitxers no hi ha foto: les regles queden inactives", () => {
    const dir = stateDir();

    expect(readHostSnapshot(dir, ["2026-12-03", "2026-12-04"])).toBeNull();
    expect(hostSeriesState(dir, ["2026-12-03", "2026-12-04"], "2026-12-04T08:30:00.000Z")).toBe(
      "missing",
    );
  });

  it("diu si la sèrie és al dia o si el cron s'ha aturat", () => {
    const dir = stateDir();
    write(dir, "capacity-2026-12-04.jsonl", [sample("2026-12-04T09:20:00+01:00")]);

    expect(hostSeriesState(dir, ["2026-12-04"], "2026-12-04T08:30:00.000Z")).toBe("ok");
    expect(hostSeriesState(dir, ["2026-12-04"], "2026-12-04T09:00:00.000Z")).toBe("stale");
  });

  it("agrega la finestra de 30 min i descarta una línia a mitges", () => {
    const dir = stateDir();
    const rows = [
      sample("2026-12-04T08:00:00+01:00", { oom_kills: 1, psi_mem_full_avg10: 12 }),
      sample("2026-12-04T08:05:00+01:00", { oom_kills: 1, psi_mem_full_avg10: 0 }),
      sample("2026-12-04T08:10:00+01:00", { oom_kills: 2, psi_mem_full_avg10: 3 }),
      sample("2026-12-04T08:15:00+01:00", {
        oom_kills: 2,
        swap_used_pct: 60,
        swap_in_kbs: 12,
        load1_pcpu: 1.9,
      }),
    ];
    write(dir, "capacity-2026-12-04.jsonl", rows);
    fs.appendFileSync(path.join(dir, "capacity-2026-12-04.jsonl"), '{"at":"2026-12-04T08:20');

    const snapshot = readHostSnapshot(dir, ["2026-12-03", "2026-12-04"]);

    expect(snapshot).not.toBeNull();
    expect(snapshot?.samples).toBe(4);
    expect(snapshot?.oomKills).toBe(1);
    expect(snapshot?.psiMemFull).toBe(12);
    expect(snapshot?.swapUsedPct).toBe(60);
    expect(snapshot?.swapActive).toBe(true);
    expect(snapshot?.loadPerCore).toBe(1.9);
    expect(snapshot?.disk).toBeNull();
  });

  it("llegeix també el dia anterior per cobrir el canvi de dia", () => {
    const dir = stateDir();
    write(dir, "capacity-2026-12-03.jsonl", [sample("2026-12-03T23:55:00+01:00")]);
    write(dir, "capacity-2026-12-04.jsonl", [sample("2026-12-04T00:00:00+01:00")]);

    const snapshot = readHostSnapshot(dir, ["2026-12-03", "2026-12-04"]);

    expect(snapshot?.samples).toBe(2);
    expect(snapshot?.at).toBe("2026-12-04T00:00:00+01:00");
  });

  it("projecta el muntatge més ple amb el cru dels dies complets, sense el plegat", () => {
    const dir = stateDir();
    const days = Array.from({ length: 8 }, (_, index) =>
      new Date(Date.UTC(2026, 10, 27 + index)).toISOString().slice(0, 10),
    );
    for (const [index, day] of days.entries()) {
      // Els set dies complets pugen un punt al dia; el d'avui només té la mostra d'ara.
      write(dir, `capacity-${day}.jsonl`, [
        sample(`${day}T09:00:00+01:00`, {
          fs_max_used_pct: index === 7 ? 57 : 50 + index,
          fs_max_mnt: "/home",
        }),
      ]);
    }
    // El plegat pot ser vell o no existir: la projecció no el mira.
    write(dir, "capacity-daily.jsonl", []);

    // Dies complets 50 → 56 (un punt al dia) i avui al 57: (90 - 57) / 1 = 33 dies.
    expect(readHostSnapshot(dir, days)?.disk).toEqual({
      daysToFull: 33,
      usedPct: 57,
      mount: "/home",
    });
  });

  it("el dia d'avui a mitges no mou el pendent", () => {
    const dir = stateDir();
    const days = Array.from({ length: 8 }, (_, index) =>
      new Date(Date.UTC(2026, 10, 27 + index)).toISOString().slice(0, 10),
    );
    for (const [index, day] of days.entries()) {
      const used = index === 7 ? 57 : index === 6 ? 80 : 50 + index;
      write(dir, `capacity-${day}.jsonl`, [
        sample(`${day}T09:00:00+01:00`, { fs_max_used_pct: used, fs_max_mnt: "/home" }),
      ]);
    }

    // Pendent dels dies complets (50 → 80): (90 - 57) / 5 = 7 dies. Si el 57
    // d'avui comptés com a punt, el pendent cauria a ~1/dia i en diria 33.
    expect(readHostSnapshot(dir, days)?.disk?.daysToFull).toBe(7);
  });

  it("no projecta si el plegat té la tendència però el cru no", () => {
    const dir = stateDir();
    write(
      dir,
      "capacity-daily.jsonl",
      Array.from({ length: 7 }, (_, index) => ({
        day: new Date(Date.UTC(2026, 10, 28 + index)).toISOString().slice(0, 10),
        fs_max_used_pct_max: 50 + index,
        fs_max_mnt: "/home",
      })),
    );
    write(dir, "capacity-2026-12-04.jsonl", [
      sample("2026-12-04T08:00:00+01:00", { fs_max_used_pct: 56, fs_max_mnt: "/home" }),
    ]);

    expect(readHostSnapshot(dir, ["2026-12-04"])?.disk).toBeNull();
  });

  it("no hereta el pendent d'un altre muntatge ni projecta sense muntatge", () => {
    const dir = stateDir();
    const days = Array.from({ length: 7 }, (_, index) =>
      new Date(Date.UTC(2026, 10, 27 + index)).toISOString().slice(0, 10),
    );
    for (const [index, day] of days.entries()) {
      write(dir, `capacity-${day}.jsonl`, [
        sample(`${day}T08:00:00+01:00`, { fs_max_used_pct: 50 + index, fs_max_mnt: "/" }),
      ]);
    }
    // El pitjor muntatge d'ara és un altre: el pendent de `/` no hi val.
    write(dir, "capacity-2026-12-04.jsonl", [
      sample("2026-12-04T08:00:00+01:00", { fs_max_used_pct: 80, fs_max_mnt: "/home" }),
    ]);
    const allDays = [...days, "2026-12-04"];

    expect(readHostSnapshot(dir, allDays)?.disk).toBeNull();

    // Sense `fs_max_mnt` a la mostra crua, l'avís no podria dir de quin disc parla.
    write(dir, "capacity-2026-12-04.jsonl", [
      sample("2026-12-04T08:05:00+01:00", { fs_max_used_pct: 80, fs_max_mnt: null }),
    ]);

    expect(readHostSnapshot(dir, allDays)?.disk).toBeNull();
  });

  it("no projecta amb menys de set dies complets, amb un forat o amb el disc pla", () => {
    const dir = stateDir();
    const couple = ["2026-11-28", "2026-11-29"];
    for (const [index, day] of couple.entries()) {
      write(dir, `capacity-${day}.jsonl`, [
        sample(`${day}T08:00:00+01:00`, { fs_max_used_pct: 50 + index, fs_max_mnt: "/home" }),
      ]);
    }

    expect(readHostSnapshot(dir, couple)?.disk).toBeNull();

    const days = Array.from({ length: 8 }, (_, index) =>
      new Date(Date.UTC(2026, 10, 27 + index)).toISOString().slice(0, 10),
    );
    // Un dia complet sense mostra deixa sis punts: no n'hi ha prou.
    for (const [index, day] of days.entries()) {
      if (index === 3) {
        continue;
      }
      write(dir, `capacity-${day}.jsonl`, [
        sample(`${day}T08:00:00+01:00`, { fs_max_used_pct: 50 + index, fs_max_mnt: "/home" }),
      ]);
    }

    expect(readHostSnapshot(dir, days)?.disk).toBeNull();

    // Vuit dies plans: sense pendent positiu, no s'afirma cap data.
    const flat = Array.from({ length: 8 }, (_, index) =>
      new Date(Date.UTC(2026, 10, 27 + index)).toISOString().slice(0, 10),
    );
    for (const day of flat) {
      write(dir, `capacity-${day}.jsonl`, [sample(`${day}T08:00:00+01:00`)]);
    }

    expect(readHostSnapshot(dir, flat)?.disk).toBeNull();
  });
});
