// Cua en procés per a la simbolització dels errors del navegador.
//
// `POST /api/client-errors` no espera la traducció: la petició encua la feina i
// respon 204 de seguida. El que és lent (fins a tres mapes, 2 s cadascun) passa
// per aquí, una feina alhora, sense ocupar cap handler obert.
//
// Si la cua és plena, qui la demana ha de fer el mínim possible (desar la pila
// crua) en lloc d'esperar: val més una pila minificada que una fila perduda.
// Aquesta cua no té taula ni procés propi, i desapareix amb el backend: no és
// el sistema de jobs (ADR 0020), només una manera de no fer feina lenta dins
// d'una petició.

/** Feines esperant a més de la que s'està executant. */
export const CLIENT_ERROR_QUEUE_LIMIT = 20;

type Job = () => Promise<void>;

const pending: Job[] = [];
let running = false;
let waiters: (() => void)[] = [];

/**
 * Encaixa una feina. Torna `false` si la cua és plena i no s'ha encuat res:
 * qui crida decideix què fa en aquest cas.
 */
export function enqueueClientErrorJob(job: Job): boolean {
  if (pending.length >= CLIENT_ERROR_QUEUE_LIMIT) {
    return false;
  }
  pending.push(job);
  void runNext();
  return true;
}

/** Feines pendents o en curs: el panell no ho mira, però els tests sí. */
export function clientErrorQueueBusy(): boolean {
  return running || pending.length > 0;
}

/**
 * Espera que la cua buidi. Només per als tests i per al tancament ordenat; cap
 * petició no l'ha de fer servir perquè tornaria a bloquejar el que aquesta cua
 * existeix per no bloquejar.
 */
export function drainClientErrorQueue(): Promise<void> {
  if (!clientErrorQueueBusy()) {
    return Promise.resolve();
  }
  return new Promise((resolve) => waiters.push(resolve));
}

async function runNext(): Promise<void> {
  if (running) {
    return;
  }
  running = true;
  try {
    while (pending.length > 0) {
      const job = pending.shift();
      if (!job) {
        break;
      }
      try {
        await job();
      } catch {
        // Cada feina ja registra el seu error; una de trencada no atura la cua.
      }
    }
  } finally {
    running = false;
    const waiting = waiters;
    waiters = [];
    for (const resolve of waiting) {
      resolve();
    }
  }
}
