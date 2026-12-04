// Lector de la sèrie de capacitat del host (`capacity-sample.sh`).
//
// El host deixa una línia JSON cada 5 min a `$MONITOR_STATE_DIR` i plega cada
// dia complet a `capacity-daily.jsonl`. El contenidor la veu per un muntatge de
// només lectura; si no hi és (per exemple en desenvolupament), el lector retorna
// `null` i les regles del host queden inactives: no és cap error.
import fs from "node:fs";
import path from "node:path";

/** Mostres de 5 min que formen la finestra de 30 min de les regles. */
export const HOST_WINDOW_SAMPLES = 6;

/** Dies de sèrie diària per projectar el disc: per sota, no és una tendència. */
const PROJECTION_POINTS = 7;

/** Ús de disc a què es projecta, com fa `capacity-report.sh`. */
const FULL_PCT = 90;

/** El que les regles del host necessiten, ja agregat de la sèrie. */
export interface HostDisk {
  /** Dies fins que aquest muntatge arribi al 90 %, a la velocitat de la setmana. */
  daysToFull: number;
  /** Ús del muntatge a la darrera mostra, en %. */
  usedPct: number;
  /** Muntatge més ple de la darrera mostra: el mateix que anomena l'avís. */
  mount: string;
}

export interface HostSnapshot {
  /** ISO de l'última mostra llegida. */
  at: string;
  /** Mostres dins la finestra de 30 min (pot ser 1 si el cron acaba d'arrencar). */
  samples: number;
  /** `oom_kills` que han passat dins la finestra. */
  oomKills: number;
  /** Màxim de `psi_mem_full_avg10` de la finestra, en %. */
  psiMemFull: number;
  /** Últim `swap_used_pct`. */
  swapUsedPct: number;
  /** Si dins la finestra hi ha si/so: llavors el swap és pressió i no memòria parada. */
  swapActive: boolean;
  /** Màxim de `load1_pcpu` de la finestra. */
  loadPerCore: number;
  /** Pitjor muntatge projectat; `null` sense setmana de sèrie o sense pendent. */
  disk: HostDisk | null;
}

type Row = Record<string, unknown>;

function readRows(file: string): Row[] {
  let raw: string;
  try {
    raw = fs.readFileSync(file, "utf8");
  } catch {
    return [];
  }
  const rows: Row[] = [];
  for (const line of raw.split("\n")) {
    if (!line.trim()) {
      continue;
    }
    try {
      const parsed: unknown = JSON.parse(line);
      if (typeof parsed === "object" && parsed !== null) {
        rows.push(parsed as Row);
      }
    } catch {
      // L'última línia pot estar a mitges si el cron escriu mentre es llegeix.
    }
  }
  return rows;
}

function num(row: Row | undefined, key: string): number | null {
  const value = row?.[key];
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function text(row: Row | undefined, key: string): string | null {
  const value = row?.[key];
  return typeof value === "string" ? value : null;
}

/**
 * Projecta el muntatge més ple de la darrera mostra (`fs_max_mnt`), que és el
 * mateix que anomena l'avís. El pendent surt de la sèrie diària d'aquell
 * muntatge (`fs_max_used_pct_max` dels dies en què era el pitjor) i la projecció
 * arrenca del valor d'ara de la mostra crua: el muntatge, el percentatge i els
 * dies parlen sempre del mateix disc. Si el pitjor muntatge ha canviat o no té
 * set dies de sèrie, no es projecta res: heretar el pendent d'un altre disc
 * donaria un avís que no es pot comprovar.
 */
function diskProjection(stateDir: string, latest: Row): HostDisk | null {
  const mount = text(latest, "fs_max_mnt");
  const current = num(latest, "fs_max_used_pct");
  if (mount === null || current === null) {
    return null;
  }
  // Els set darrers dies plegats, tots del mateix muntatge: un `/home` antic
  // d'abans que el pitjor muntatge canviés no és la tendència d'ara.
  const rows = readRows(path.join(stateDir, "capacity-daily.jsonl"))
    .filter((row) => text(row, "day") !== null && num(row, "fs_max_used_pct_max") !== null)
    .sort((a, b) => (text(a, "day") ?? "").localeCompare(text(b, "day") ?? ""))
    .slice(-PROJECTION_POINTS)
    .filter((row) => text(row, "fs_max_mnt") === mount);
  const first = rows[0];
  const last = rows[rows.length - 1];
  if (!first || !last || rows.length < PROJECTION_POINTS) {
    return null;
  }
  const from = Date.parse(`${text(first, "day") ?? ""}T00:00:00Z`);
  const to = Date.parse(`${text(last, "day") ?? ""}T00:00:00Z`);
  const span = (to - from) / 86_400_000;
  const used = num(last, "fs_max_used_pct_max") ?? 0;
  const slope = (used - (num(first, "fs_max_used_pct_max") ?? 0)) / span;
  if (!Number.isFinite(span) || span <= 0 || !Number.isFinite(slope) || slope <= 0.01) {
    return null;
  }
  return {
    daysToFull: Math.max(0, Math.round((FULL_PCT - current) / slope)),
    usedPct: current,
    mount,
  };
}

/**
 * Agregar les mostres dels dies indicats (el d'ahir i avui, per si encara no ha
 * passat el primer mostreig del dia) en el que necessiten les regles.
 */
export function readHostSnapshot(stateDir: string, days: readonly string[]): HostSnapshot | null {
  const rows = days
    .flatMap((day) => readRows(path.join(stateDir, `capacity-${day}.jsonl`)))
    .filter((row) => text(row, "at") !== null && num(row, "oom_kills") !== null)
    .sort((a, b) => (text(a, "at") ?? "").localeCompare(text(b, "at") ?? ""));
  const last = rows[rows.length - 1];
  if (!last) {
    return null;
  }
  const window = rows.slice(-HOST_WINDOW_SAMPLES);
  const first = window[0] ?? last;
  const oomKills = Math.max(0, (num(last, "oom_kills") ?? 0) - (num(first, "oom_kills") ?? 0));

  return {
    at: text(last, "at") ?? "",
    samples: window.length,
    oomKills,
    psiMemFull: Math.max(...window.map((row) => num(row, "psi_mem_full_avg10") ?? 0)),
    swapUsedPct: num(last, "swap_used_pct") ?? 0,
    swapActive: window.some(
      (row) => (num(row, "swap_in_kbs") ?? 0) > 0 || (num(row, "swap_out_kbs") ?? 0) > 0,
    ),
    loadPerCore: Math.max(...window.map((row) => num(row, "load1_pcpu") ?? 0)),
    disk: diskProjection(stateDir, last),
  };
}

/** Si el host ja ha escrit la mostra d'avui: el panell ho diu sense alarmar. */
export function hostSeriesAvailable(stateDir: string, day: string): boolean {
  return fs.existsSync(path.join(stateDir, `capacity-${day}.jsonl`));
}
