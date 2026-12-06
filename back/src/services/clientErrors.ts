/**
 * Errors del navegador: entrada i sanejament.
 *
 * El front envia excepcions que el backend no pot veure (render, MapLibre,
 * chunks que ja no existeixen després d'un desplegament). Aquest mòdul només
 * té les peces pures: el que s'accepta, com es retalla i quantes peticions
 * admet una IP. La ruta (`routes/clientErrors.ts`) les fa servir i el que
 * acaba al log és sempre text acotat, sense query strings ni dades de la URL.
 */

/** Tipus d'error que el client pot enviar. */
export type ClientErrorKind = "error" | "unhandledrejection" | "boundary";

/**
 * Només camins: res de query ni de fragment. El patró és deliberadament
 * estret (el que pot aparèixer en una ruta de la SPA) perquè el valor acaba al
 * log i no hi ha d'entrar res que no sigui un camí.
 */
const ROUTE_PATTERN = /^\/[A-Za-z0-9._~!$&'()*+,;=:@%/-]{0,199}$/;

/** Camí sanejat, o `null` si el que ha arribat no és un camí. */
export function sanitizeClientRoute(value: string | undefined): string | null {
  if (!value) {
    return null;
  }
  const [path] = value.split(/[?#]/);
  return path && ROUTE_PATTERN.test(path) ? path : null;
}

/** Espais col·lapsats i mida acotada: una línia de log, no un document. */
export function sanitizeClientText(value: string, max: number): string {
  return value.replace(/\s+/g, " ").trim().slice(0, max);
}

/**
 * Pila sanejat: es conserven els salts de línia (sense ells la pila no es pot
 * llegir) i s'hi treuen els caràcters de control que no són tabulador ni salt.
 */
export function sanitizeClientStack(value: string, max: number): string {
  const normalized = value.replace(/\r\n?/g, "\n");
  let clean = "";

  for (const char of normalized) {
    const code = char.charCodeAt(0);
    // Salt de línia i tabulador sí; la resta de controls i DEL, fora.
    if (char === "\n" || char === "\t" || (code >= 0x20 && code !== 0x7f)) {
      clean += char;
    }
  }

  return clean.slice(0, max);
}

/** Fre per clau (la IP) dins d'una finestra mòbil. */
export interface ErrorBudget {
  /** Apunta un intent i diu si passa. */
  allow(key: string): boolean;
  /** Oblida-ho tot (tests i reinicis). */
  reset(): void;
}

/**
 * Fre en memòria: el recompte es perd en reiniciar el procés, com el del login.
 * És suficient perquè el pitjor cas és un client en bucle, no un atac dirigit
 * (aquest el para Nginx, `docs/DEV.md` §10.12).
 */
export function createErrorBudget(options: {
  limit: number;
  windowMs: number;
  clock?: () => number;
}): ErrorBudget {
  const hits = new Map<string, number[]>();
  const clock = options.clock ?? (() => Date.now());

  return {
    allow(key: string): boolean {
      const now = clock();
      const from = now - options.windowMs;
      const recent = (hits.get(key) ?? []).filter((at) => at > from);

      if (recent.length >= options.limit) {
        hits.set(key, recent);
        return false;
      }

      recent.push(now);
      hits.set(key, recent);

      // Les claus velles no es poden acumular sense límit: si el mapa creix,
      // s'escombra el que ja no té cap marca dins la finestra.
      if (hits.size > 1_000) {
        for (const [other, marks] of hits) {
          if (marks.every((at) => at <= from)) {
            hits.delete(other);
          }
        }
      }

      return true;
    },
    reset(): void {
      hits.clear();
    },
  };
}
