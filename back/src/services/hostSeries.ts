// Lector de la sèrie de capacitat del host (`capacity-sample.sh`).
//
// El host deixa una línia JSON cada 5 min a `$MONITOR_STATE_DIR` (8 dies de
// retenció). `capacity-daily.jsonl` plega els dies per a la història llarga de
// l'informe setmanal, però aquest lector **no el fa servir**: la tendència del
// disc es calcula amb el cru dels últims dies, i així les alertes no depenen
// que l'informe s'hagi executat. El contenidor ho veu per un muntatge de només
// lectura; si no hi és (per exemple en desenvolupament), el lector retorna
// `null` i les regles del host queden inactives: no és cap error.
import fs from "node:fs";
import path from "node:path";

/** Mostres de 5 min que formen la finestra de 30 min de les regles. */
export const HOST_WINDOW_SAMPLES = 6;

/** Dies amb mostra que formen la tendència del disc: per sota, no ho és. */
const PROJECTION_POINTS = 7;

/** Dies de cru que cal llegir: els set de la tendència i el d'avui. */
export const HOST_RAW_DAYS = 8;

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
  /** Pitjor muntatge projectat; `null` sense set dies de cru del mateix muntatge o sense pendent. */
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

/** Un dia de cru, amb el nom del fitxer per etiquetar el punt de la tendència. */
interface DayRows {
  day: string;
  rows: Row[];
}

/**
 * Projecta el muntatge més ple de la darrera mostra (`fs_max_mnt`), que és el
 * mateix que anomena l'avís, amb el cru dels últims dies: un punt per dia (la
 * mostra amb el pitjor ús i el muntatge d'aquella mateixa mostra). No llegeix
 * `capacity-daily.jsonl`, així que no depèn que l'informe setmanal hagi plegat
 * res. Si el pitjor muntatge ha canviat o no hi ha set dies, no es projecta:
 * heretar el pendent d'un altre disc donaria un avís que no es pot comprovar.
 */
function diskProjection(perDay: readonly DayRows[], latest: Row): HostDisk | null {
  const mount = text(latest, "fs_max_mnt");
  const current = num(latest, "fs_max_used_pct");
  if (mount === null || current === null) {
    return null;
  }

  const points: { day: string; used: number; mount: string | null }[] = [];
  for (const entry of perDay) {
    let peak: { used: number; mount: string | null } | null = null;
    for (const row of entry.rows) {
      const used = num(row, "fs_max_used_pct");
      if (used !== null && (peak === null || used > peak.used)) {
        peak = { used, mount: text(row, "fs_max_mnt") };
      }
    }
    if (peak !== null) {
      points.push({ day: entry.day, ...peak });
    }
  }

  points.sort((a, b) => a.day.localeCompare(b.day));
  const window = points.slice(-PROJECTION_POINTS);
  const first = window[0];
  const last = window[window.length - 1];
  if (!first || !last || window.length < PROJECTION_POINTS) {
    return null;
  }
  if (window.some((point) => point.mount !== mount)) {
    return null;
  }
  const from = Date.parse(`${first.day}T00:00:00Z`);
  const to = Date.parse(`${last.day}T00:00:00Z`);
  const span = (to - from) / 86_400_000;
  const slope = (last.used - first.used) / span;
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
 * Agregar les mostres dels dies indicats (avui i els set anteriors) en el que
 * necessiten les regles.
 */
export function readHostSnapshot(stateDir: string, days: readonly string[]): HostSnapshot | null {
  const perDay: DayRows[] = days.map((day) => ({
    day,
    rows: readRows(path.join(stateDir, `capacity-${day}.jsonl`)),
  }));
  const rows = perDay
    .flatMap((entry) => entry.rows)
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
    disk: diskProjection(perDay, last),
  };
}

/** Si el host ja ha escrit la mostra d'avui: el panell ho diu sense alarmar. */
export function hostSeriesAvailable(stateDir: string, day: string): boolean {
  return fs.existsSync(path.join(stateDir, `capacity-${day}.jsonl`));
}
