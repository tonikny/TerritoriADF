// Finestra mòbil de peticions dels últims minuts.
//
// `request_stats` és diari: per als llindars de 5 min (taxa de 5xx, p95, 401
// massiu) cal una sèrie en memòria. És la mateixa que alimenta el buffer del
// flush i no toca el disc. Es perd en reiniciar el procés, que és el correcte:
// un avís de «5 min» no ha de creuar un reinici amb dades d'abans.
//
// Els buckets són els quatre de `request_stats` (`ms_le_50/100/300/1000`): el
// p95 aproximat surt del primer bucket on la suma acumulada arriba al 95 % de
// les lectures, sense desar cap petició.

/** Rutes que no són «lectura de persones» i queden fora del p95. */
const NON_READING_PREFIXES = ["/api/monitoring", "/api/auth"];

/** Límit superior de cada bucket, en mil·lisegons. */
export const BUCKET_BOUNDS = [50, 100, 300, 1000] as const;

/** Minuts que es guarden a la finestra: prou per a la finestra de 15 min. */
const MAX_MINUTES = 30;

export interface MinuteSample {
  /** `YYYY-MM-DDTHH:mm` en UTC: només identifica el minut. */
  minute: string;
  requests: number;
  errors: number;
  unauthorized: number;
  readRequests: number;
  readBuckets: [number, number, number, number];
}

/** Agregat d'una finestra de N minuts. */
export interface WindowTotals {
  requests: number;
  errors: number;
  unauthorized: number;
  readRequests: number;
  readBuckets: number[];
}

const samples = new Map<string, MinuteSample>();

/** Si una petició compta per al p95 de lectura (GET d'API, sense monitor ni auth). */
export function isReadingRoute(method: string, route: string): boolean {
  if (method !== "GET" || !route.startsWith("/api/") || route === "/api/tracking/stream") {
    return false;
  }
  return !NON_READING_PREFIXES.some((prefix) => route.startsWith(prefix));
}

/** Índex del bucket d'una durada; `null` si passa de l'últim (`> 1 s`). */
export function bucketIndexOf(ms: number): number | null {
  for (const [index, bound] of BUCKET_BOUNDS.entries()) {
    if (ms <= bound) {
      return index;
    }
  }
  return null;
}

function minuteOf(iso: string): string {
  return iso.slice(0, 16);
}

function sampleFor(minute: string): MinuteSample {
  let sample = samples.get(minute);
  if (!sample) {
    sample = {
      minute,
      requests: 0,
      errors: 0,
      unauthorized: 0,
      readRequests: 0,
      readBuckets: [0, 0, 0, 0],
    };
    samples.set(minute, sample);
  }
  return sample;
}

/** Suma una petició a la finestra. Només memòria: no pot fallar ni escriure res. */
export function recordSample(input: {
  at: string;
  method: string;
  route: string;
  statusCode: number;
  durationMs: number;
}): void {
  const sample = sampleFor(minuteOf(input.at));

  sample.requests += 1;
  if (input.statusCode >= 500) {
    sample.errors += 1;
  }
  if (input.statusCode === 401) {
    sample.unauthorized += 1;
  }

  if (isReadingRoute(input.method, input.route)) {
    sample.readRequests += 1;
    const index = bucketIndexOf(input.durationMs);
    if (index !== null) {
      // Acumulats com a `request_stats`: una petició de 40 ms també és ≤ 100,
      // ≤ 300 i ≤ 1000. Així `count − ms_le_1000` és el nombre de lentes.
      for (let i = index; i < sample.readBuckets.length; i++) {
        sample.readBuckets[i] = (sample.readBuckets[i] ?? 0) + 1;
      }
    }
  }

  // Es poda amb la inserció, no amb un temporitzador: si el servei està aturat
  // no creix, i si torna no arrossega minuts vells.
  const oldest = new Date(Date.parse(`${sample.minute}:00.000Z`) - MAX_MINUTES * 60_000)
    .toISOString()
    .slice(0, 16);
  for (const minute of samples.keys()) {
    if (minute < oldest) {
      samples.delete(minute);
    }
  }
}

/** Buidar la finestra (tests i eines). */
export function resetWindow(): void {
  samples.clear();
}

/** Agregat dels últims `minutes` minuts acabats en `nowIso` (inclòs el d'ara). */
export function recentTotals(nowIso: string, minutes: number): WindowTotals {
  const cutoff = minuteOf(new Date(Date.parse(nowIso) - minutes * 60_000).toISOString());
  const totals: WindowTotals = {
    requests: 0,
    errors: 0,
    unauthorized: 0,
    readRequests: 0,
    readBuckets: [0, 0, 0, 0],
  };

  for (const sample of samples.values()) {
    if (sample.minute < cutoff) {
      continue;
    }
    totals.requests += sample.requests;
    totals.errors += sample.errors;
    totals.unauthorized += sample.unauthorized;
    totals.readRequests += sample.readRequests;
    for (const [index, value] of sample.readBuckets.entries()) {
      totals.readBuckets[index] = (totals.readBuckets[index] ?? 0) + value;
    }
  }

  return totals;
}

/**
 * p95 aproximat a partir dels bucket s acumulats: el llindar del primer bucket
 * on la suma arriba al 95 % de les lectures. Amb menys de 20 lectures el
 * percentil no vol dir res i es retorna `null`.
 */
export function p95FromBuckets(buckets: readonly number[], count: number): number | null {
  if (count < 20 || buckets.length < BUCKET_BOUNDS.length) {
    return null;
  }

  const target = count * 0.95;
  for (const [index, bound] of BUCKET_BOUNDS.entries()) {
    if ((buckets[index] ?? 0) >= target) {
      return bound;
    }
  }

  // Més del 5 % passen d'1 s: el p95 és, com a mínim, l'últim bucket.
  return BUCKET_BOUNDS[BUCKET_BOUNDS.length - 1] ?? null;
}
