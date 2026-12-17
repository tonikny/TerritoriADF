// Estat de connexió confirmat amb el servidor.
//
// `navigator.onLine` només reflecteix el que pensa el navegador: pot ser fals
// amb connexió real (VPN, xarxa sense sondatge, canvi de Wi-Fi a dades) i no
// sempre dispara `online` en tornar. Per això l'estat es confirma amb una sonda
// a `/api/config` amb `cache: "no-store"`: aquest camí no és a la caché del
// service worker i sempre va a la xarxa.

/** Camí de la sonda: públic, lleuger i fora de la caché del service worker. */
const PROBE_URL = "/api/config";
const PROBE_TIMEOUT_MS = 3_000;

function browserOnline(): boolean {
  return typeof navigator === "undefined" ? true : navigator.onLine;
}

let online = browserOnline();
let inFlight: Promise<boolean> | null = null;
let probeAgain = false;
const listeners = new Set<() => void>();

function setOnline(next: boolean): void {
  if (next === online) {
    return;
  }
  online = next;
  for (const listener of listeners) {
    listener();
  }
}

/** Estat actual segons l'última sonda. */
export function isOnline(): boolean {
  return online;
}

/** Subscripció per a `useSyncExternalStore`. */
export function subscribeOnline(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Pregunta al servidor si respon. Qualsevol resposta conta com a en línia. */
async function probeServer(): Promise<boolean> {
  try {
    await fetch(PROBE_URL, {
      cache: "no-store",
      credentials: "same-origin",
      signal: AbortSignal.timeout(PROBE_TIMEOUT_MS),
    });
    return true;
  } catch {
    return false;
  }
}

/** Sonda el servidor i actualitza l'estat compartit. No llança mai. */
export function verifyConnection(): Promise<boolean> {
  if (inFlight) {
    // Una sonda demanada mentre una altra vola (p. ex. `online` just després
    // d'`offline`) no es pot quedar amb el resultat vell: es torna a fer en acabar.
    probeAgain = true;
    return inFlight;
  }
  inFlight = (async () => {
    let ok = await probeServer();
    while (probeAgain) {
      probeAgain = false;
      ok = await probeServer();
    }
    setOnline(ok);
    return ok;
  })().finally(() => {
    inFlight = null;
  });
  return inFlight;
}
