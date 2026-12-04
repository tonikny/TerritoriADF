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

import { hostSeriesAvailable, readHostSnapshot } from "../src/services/hostSeries.js";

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
    expect(hostSeriesAvailable(dir, "2026-12-04")).toBe(false);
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

  it("projecta el muntatge més ple amb la sèrie diària d'aquell mateix muntatge", () => {
    const dir = stateDir();
    const daily = Array.from({ length: 7 }, (_, index) => ({
      day: new Date(Date.UTC(2026, 10, 28 + index)).toISOString().slice(0, 10),
      fs_max_used_pct_max: 50 + index,
      fs_max_mnt: "/home",
    }));
    write(dir, "capacity-daily.jsonl", daily);
    write(dir, "capacity-2026-12-04.jsonl", [
      sample("2026-12-04T08:00:00+01:00", { fs_max_used_pct: 57, fs_max_mnt: "/home" }),
    ]);

    // El muntatge puja un punt al dia i avui és al 57 %: (90 - 57) / 1 = 33 dies.
    expect(readHostSnapshot(dir, ["2026-12-04"])?.disk).toEqual({
      daysToFull: 33,
      usedPct: 57,
      mount: "/home",
    });
  });

  it("no hereta el pendent d'un altre muntatge ni projecta sense muntatge", () => {
    const dir = stateDir();
    write(
      dir,
      "capacity-daily.jsonl",
      Array.from({ length: 7 }, (_, index) => ({
        day: new Date(Date.UTC(2026, 10, 28 + index)).toISOString().slice(0, 10),
        fs_max_used_pct_max: 50 + index,
        fs_max_mnt: "/",
      })),
    );
    // El pitjor muntatge d'ara és un altre: el pendent de `/` no hi val.
    write(dir, "capacity-2026-12-04.jsonl", [
      sample("2026-12-04T08:00:00+01:00", { fs_max_used_pct: 80, fs_max_mnt: "/home" }),
    ]);

    expect(readHostSnapshot(dir, ["2026-12-04"])?.disk).toBeNull();

    // Set dies antics de `/home` fora de la finestra no són la tendència d'ara.
    const dayAt = (offset: number): string =>
      new Date(Date.UTC(2026, 10, 1 + offset)).toISOString().slice(0, 10);
    write(dir, "capacity-daily.jsonl", [
      ...Array.from({ length: 7 }, (_, index) => ({
        day: dayAt(index),
        fs_max_used_pct_max: 50 + index,
        fs_max_mnt: "/home",
      })),
      ...Array.from({ length: 7 }, (_, index) => ({
        day: dayAt(7 + index),
        fs_max_used_pct_max: 40,
        fs_max_mnt: "/",
      })),
    ]);

    expect(readHostSnapshot(dir, ["2026-12-04"])?.disk).toBeNull();

    // Sense `fs_max_mnt` a la mostra crua, l'avís no podria dir de quin disc parla.
    write(dir, "capacity-2026-12-04.jsonl", [
      sample("2026-12-04T08:05:00+01:00", { fs_max_used_pct: 80, fs_max_mnt: null }),
    ]);

    expect(readHostSnapshot(dir, ["2026-12-04"])?.disk).toBeNull();
  });

  it("no projecta res sense setmana o amb el disc pla", () => {
    const dir = stateDir();
    write(dir, "capacity-daily.jsonl", [
      { day: "2026-11-28", fs_max_used_pct_max: 50 },
      { day: "2026-11-29", fs_max_used_pct_max: 51 },
    ]);
    write(dir, "capacity-2026-12-04.jsonl", [sample("2026-12-04T08:00:00+01:00")]);

    expect(readHostSnapshot(dir, ["2026-12-04"])?.disk).toBeNull();

    write(
      dir,
      "capacity-daily.jsonl",
      Array.from({ length: 7 }, (_, index) => ({
        day: new Date(Date.UTC(2026, 10, 28 + index)).toISOString().slice(0, 10),
        fs_max_used_pct_max: 50,
      })),
    );

    expect(readHostSnapshot(dir, ["2026-12-04"])?.disk).toBeNull();
  });
});
